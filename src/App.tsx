import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArtworkItem,
  AutoLayoutState,
  CustomCopyContent,
  CustomFontEntry,
  CustomTextOverride,
  FontRole,
  FontRoleSettings,
  PhotoSaliencyMap,
  SavedCard,
  StylePreset,
  TextLibraryKey,
  ViewMode,
} from './types/autolayout';
import {
  CHINESE_PRESETS,
  EN_FONTS,
  ENGLISH_PRESETS,
  ZH_FONTS,
} from './data/presets';
import { generateLayout } from './engine/layoutEngine';
import { getBuiltInArtworks } from './utils/artworks';
import { TONE_SWATCHES } from './utils/color';
import { exportPosterPng, exportPosterSvg } from './utils/exporter';
import { loadLocalFontFile } from './utils/fontLoader';
import {
  createArtworkFromFile,
  loadCustomArtworks,
  MAX_CUSTOM_ARTWORKS,
  persistCustomArtworks,
} from './utils/imageLibrary';
import { SeededRNG } from './utils/prng';
import { analyzePhotoSaliency } from './utils/saliency';
import { decodeStateFromHash, encodeStateToHash } from './utils/shareLink';
import { TopToolbar } from './components/TopToolbar';
import { PosterCanvas } from './components/PosterCanvas';
import { ContactSheetGrid } from './components/ContactSheetGrid';
import { SavedBoardTray } from './components/SavedBoardTray';
import { SidebarInspector } from './components/SidebarInspector';
import { ImagePickerModal } from './components/ImagePickerModal';
import { CampaignKitModal } from './components/CampaignKitModal';

const STORAGE_PRESETS_KEY = 'autolayout_custom_presets_v1';
const STORAGE_SAVED_KEY = 'autolayout_saved_cards_v1';
const STORAGE_COPY_KEY = 'autolayout_copy_settings_v1';

interface SavedCopySettings {
  textLibrary?: TextLibraryKey;
  customCopy?: CustomCopyContent;
  imagePoolMode?: 'all' | 'custom';
}

function loadCopySettings(): SavedCopySettings | null {
  try {
    const raw = localStorage.getItem(STORAGE_COPY_KEY);
    return raw ? (JSON.parse(raw) as SavedCopySettings) : null;
  } catch {
    return null;
  }
}

function loadJsonArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mutateStateRespectingLocks(
  base: AutoLayoutState,
  artworks: ArtworkItem[],
  salt: number
): AutoLayoutState {
  const rng = new SeededRNG(salt);
  const locks = base.geneLocks;

  const nextSeed = locks.structure ? base.seed : Math.floor(rng.next() * 9000000) + 100000;
  const nextCopySeed = locks.copy ? base.copySeed : Math.floor(rng.next() * 9000000) + 100000;

  let nextToneId = base.toneId;
  let nextCustomToneHex = base.customToneHex;
  if (!locks.tone) {
    nextToneId = rng.pick(TONE_SWATCHES).id;
    nextCustomToneHex = null;
  }

  let nextArtworkId = base.activeArtworkId;
  let nextCustomImageUrl = base.customImageUrl;
  let nextExtracted = base.extractedColors;
  let nextImageOn = base.layers.image;
  if (!locks.image) {
    const customPool = artworks.filter((a) => a.source === 'custom');
    const pool =
      base.imagePoolMode === 'custom' && customPool.length > 0 ? customPool : artworks;
    const art = rng.pick(pool);
    nextArtworkId = art.id;
    nextCustomImageUrl = null;
    nextExtracted = art.palette;
    nextImageOn = base.randomSlice ? true : rng.chance(0.58);
  }

  let nextFontRoles = base.fontRoles;
  if (!locks.typography && base.experimentMode && rng.chance(0.5)) {
    const pool = base.presetLang === 'zh' ? ZH_FONTS : EN_FONTS;
    const picked = rng.pick(pool);
    nextFontRoles = {
      ...base.fontRoles,
      display: {
        ...base.fontRoles.display,
        fontFamily: picked.family,
        weight: rng.pick([300, 400, 600, 700, 800]),
      },
    };
  }

  const nextGridMode =
    !locks.structure && base.experimentMode
      ? rng.pick(['orthogonal', 'non-orthogonal', 'math-curve'] as const)
      : base.gridMode;

  return {
    ...base,
    seed: nextSeed,
    copySeed: nextCopySeed,
    toneId: nextToneId,
    customToneHex: nextCustomToneHex,
    gridMode: nextGridMode,
    fontRoles: nextFontRoles,
    activeArtworkId: nextArtworkId,
    customImageUrl: nextCustomImageUrl,
    extractedColors: nextExtracted,
    layers: {
      ...base.layers,
      image: nextImageOn,
    },
    textOverrides: {},
  };
}

function createInitialState(initialArtworks: ArtworkItem[]): AutoLayoutState {
  const firstPreset = ENGLISH_PRESETS[1];
  const firstArt = initialArtworks[2] ?? initialArtworks[0];
  const base: AutoLayoutState = {
    seed: 202611,
    copySeed: 202611,
    fontShakeSeed: 1,
    aspectRatio: '3:4',
    customRatio: { w: 4, h: 5 },
    zoom: 88,
    viewMode: 'single',
    unlockText: false,
    uiTheme: 'dark',
    uiAccent: '#3CE09B',

    geneLocks: {
      structure: false,
      tone: false,
      typography: true,
      image: false,
      copy: false,
    },

    presetLang: 'en',
    activePresetId: firstPreset.id,

    layers: {
      base: true,
      zones: true,
      lines: true,
      nodes: true,
      grid: true,
      image: true,
      title: true,
      small: true,
      graphics: true,
      decor: true,
      dash: true,
    },
    experimentMode: false,
    randomSlice: false,
    smartPhotoGuard: true,
    writingDirection: 'horizontal',

    canvasTune: {
      contrast: 100,
      saturation: 100,
      brightness: 100,
    },

    gridMode: 'non-orthogonal',
    gridIntensity: 1.0,
    masterColumns: 0,
    masterMargin: 'balanced',

    titleOverallSize: 1.05,
    lockTitleSize: false,
    smallTextSize: 1.0,
    largeGroupCount: 1,
    smallGroupCount: 1,
    smallGroupRelativeSize: 50,
    alignMode: 'auto',
    poetryCount: 1,
    poetrySize: 25,

    fontsInvolved: 2,
    textLibrary: 'modern-en',
    customCopyLines:
      '在结构中\n发现偶然\nStructure Meets Chance\n每一次开始，都值得被留白\nAutoLayout 1.0',
    customCopy: {
      eyebrow: 'CUSTOM · 01',
      headline: '在结构中\n发现偶然\nStructure Meets Chance',
      support: '每一次开始，都值得被留白',
      poetry: 'AutoLayout 1.0\nStructure meets chance',
    },
    activeFontRole: 'display',
    fontEditLang: 'en',
    fontRoles: {
      display: {
        fontFamily: firstPreset.displayFont,
        weight: firstPreset.displayWeight,
        italic: Boolean(firstPreset.displayItalic),
        caseMode: firstPreset.displayCase ?? 'as-is',
        sizeScale: 1.05,
        letterSpacing: firstPreset.displayTracking ?? 0,
        lineHeight: firstPreset.displayLeading ?? 1.04,
        wrapWidth: 0.95,
      },
      support: {
        fontFamily: firstPreset.supportFont,
        weight: firstPreset.supportWeight,
        italic: Boolean(firstPreset.supportItalic),
        caseMode: 'as-is',
        sizeScale: 1.0,
        letterSpacing: 0.04,
        lineHeight: 1.35,
        wrapWidth: 0.9,
      },
      meta: {
        fontFamily: firstPreset.metaFont,
        weight: 400,
        italic: false,
        caseMode: 'upper',
        sizeScale: 1.0,
        letterSpacing: 0.08,
        lineHeight: 1.3,
        wrapWidth: 0.9,
      },
    },
    rhythm: {
      mainTitleAfterGap: 14,
      supportAfterGap: 10,
      titleGroupSpacing: 24,
      dashThickness: 2.5,
      dashGap: 12,
    },

    toneId: 'dusty-lavender',
    customToneHex: null,
    colorMode: 'standard',

    activeArtworkId: firstArt?.id ?? 'mist',
    customImageUrl: null,
    extractedColors: firstArt?.palette ?? ['#BDBED9', '#4A5173', '#1B2036', '#EAE9E4', '#7C85AE'],
    imagePoolMode: 'all',

    textOverrides: {},
  };

  // Restore the user's own copy settings (share-link hash wins when present)
  const savedCopy = loadCopySettings();
  if (savedCopy) {
    if (savedCopy.textLibrary) base.textLibrary = savedCopy.textLibrary;
    if (savedCopy.customCopy) base.customCopy = savedCopy.customCopy;
    if (savedCopy.imagePoolMode) base.imagePoolMode = savedCopy.imagePoolMode;
  }

  // Restore shareable Seed URL hash if present
  const hashPatch = decodeStateFromHash(window.location.hash);
  if (hashPatch) {
    const merged = { ...base, ...hashPatch };
    const matchedPreset = [...ENGLISH_PRESETS, ...CHINESE_PRESETS].find(
      (p) => p.id === merged.activePresetId
    );
    if (matchedPreset) {
      merged.fontRoles = {
        ...merged.fontRoles,
        display: {
          ...merged.fontRoles.display,
          fontFamily: matchedPreset.displayFont,
          weight: matchedPreset.displayWeight,
          italic: Boolean(matchedPreset.displayItalic),
          caseMode: matchedPreset.displayCase ?? 'as-is',
        },
        support: {
          ...merged.fontRoles.support,
          fontFamily: matchedPreset.supportFont,
          weight: matchedPreset.supportWeight,
        },
        meta: {
          ...merged.fontRoles.meta,
          fontFamily: matchedPreset.metaFont,
        },
      };
    }
    return merged;
  }

  return base;
}

export const App: React.FC = () => {
  const artworks = useMemo(() => getBuiltInArtworks(), []);
  const [customPresets, setCustomPresets] = useState<StylePreset[]>(() =>
    loadJsonArray<StylePreset>(STORAGE_PRESETS_KEY)
  );
  const [savedCards, setSavedCards] = useState<SavedCard[]>(() =>
    loadJsonArray<SavedCard>(STORAGE_SAVED_KEY)
  );
  const [customFonts, setCustomFonts] = useState<CustomFontEntry[]>([]);
  const [customArtworks, setCustomArtworks] = useState<ArtworkItem[]>(() =>
    loadCustomArtworks()
  );

  const allArtworks = useMemo(
    () => [...artworks, ...customArtworks],
    [artworks, customArtworks]
  );

  const [history, setHistory] = useState<AutoLayoutState[]>(() => [createInitialState(artworks)]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [contactSeedBatch, setContactSeedBatch] = useState(1);

  const state = history[historyIdx];
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [kitModalOpen, setKitModalOpen] = useState(false);
  const [saliencyMap, setSaliencyMap] = useState<PhotoSaliencyMap | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const allPresets = useMemo(
    () => [...ENGLISH_PRESETS, ...CHINESE_PRESETS, ...customPresets],
    [customPresets]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const patchState = useCallback(
    (patch: Partial<AutoLayoutState>) => {
      setHistory((prev) => {
        const next = [...prev];
        next[historyIdx] = { ...next[historyIdx], ...patch };
        return next;
      });
    },
    [historyIdx]
  );

  const pushSnapshot = useCallback(
    (nextState: AutoLayoutState) => {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        const capped = sliced.length >= 40 ? sliced.slice(sliced.length - 39) : sliced;
        return [...capped, nextState];
      });
      setHistoryIdx((prev) => Math.min(39, prev + 1));
    },
    [historyIdx]
  );

  const activeImageUrl = useMemo(() => {
    if (state.customImageUrl) return state.customImageUrl;
    return allArtworks.find((a) => a.id === state.activeArtworkId)?.dataUrl ?? null;
  }, [allArtworks, state.activeArtworkId, state.customImageUrl]);

  // Analyze active image saliency whenever image changes
  useEffect(() => {
    let cancelled = false;
    if (!activeImageUrl) {
      setSaliencyMap(null);
      return;
    }
    analyzePhotoSaliency(activeImageUrl).then((map) => {
      if (!cancelled) setSaliencyMap(map);
    });
    return () => {
      cancelled = true;
    };
  }, [activeImageUrl]);

  const layout = useMemo(() => generateLayout(state, saliencyMap), [saliencyMap, state]);

  // Persist copy settings so a refresh keeps the user's own text and image source.
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_COPY_KEY,
        JSON.stringify({
          textLibrary: state.textLibrary,
          customCopy: state.customCopy,
          imagePoolMode: state.imagePoolMode,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [state.textLibrary, state.customCopy, state.imagePoolMode]);

  // Multi-card Contact Sheet variants obeying active Gene Locks
  const contactVariants = useMemo(() => {
    if (state.viewMode === 'single') return [];
    const count = state.viewMode === 'grid-9' ? 9 : 4;
    const list: AutoLayoutState[] = [state];
    for (let i = 1; i < count; i++) {
      list.push(
        mutateStateRespectingLocks(
          state,
          allArtworks,
          (state.seed ^ (contactSeedBatch * 7919)) + i * 31337
        )
      );
    }
    return list;
  }, [allArtworks, contactSeedBatch, state]);

  useEffect(() => {
    if (layout.overflowNotice) {
      showToast('Style too large; layout auto-balanced');
    }
  }, [layout.overflowNotice, state.seed, showToast]);

  const handleDraw = useCallback(() => {
    const salt = Math.floor(Math.random() * 9999999) + 17;
    const nextState = mutateStateRespectingLocks(state, allArtworks, salt);
    setSelectedBlockId(null);
    setContactSeedBatch((b) => b + 1);
    pushSnapshot(nextState);
  }, [allArtworks, pushSnapshot, state]);

  const handleShakeFonts = useCallback(() => {
    const shakeSeed = state.fontShakeSeed + 1 + Math.floor(Math.random() * 999);
    const rng = new SeededRNG(shakeSeed);
    const primaryPool = state.presetLang === 'zh' ? ZH_FONTS : EN_FONTS;
    const supportPool = state.fontsInvolved === 1 ? primaryPool : EN_FONTS;

    const dispFont = rng.pick(primaryPool);
    const suppFont = state.fontsInvolved === 1 ? dispFont : rng.pick(supportPool);
    const metaFont =
      state.fontsInvolved >= 3
        ? rng.pick(EN_FONTS.filter((f) => f.category === 'mono'))
        : suppFont;

    const nextState: AutoLayoutState = {
      ...state,
      fontShakeSeed: shakeSeed,
      fontRoles: {
        display: {
          ...state.fontRoles.display,
          fontFamily: dispFont.family,
          weight: rng.pick([300, 400, 500, 600, 700, 800]),
          italic: dispFont.category === 'serif' && rng.chance(0.35),
          caseMode: state.presetLang === 'en' ? rng.pick(['as-is', 'upper', 'title']) : 'as-is',
          letterSpacing: rng.pick([-0.03, -0.01, 0, 0.02, 0.06, 0.1]),
          lineHeight: rng.pick([0.92, 0.98, 1.05, 1.12]),
        },
        support: {
          ...state.fontRoles.support,
          fontFamily: suppFont.family,
          weight: rng.pick([300, 400, 500]),
          italic: rng.chance(0.4),
        },
        meta: {
          ...state.fontRoles.meta,
          fontFamily: metaFont.family,
        },
      },
      rhythm: {
        ...state.rhythm,
        mainTitleAfterGap: rng.pick([8, 12, 16, 22]),
        dashThickness: rng.pick([1.5, 2, 3, 4]),
      },
    };
    pushSnapshot(nextState);
    showToast('Fonts & rhythm shaken');
  }, [pushSnapshot, showToast, state]);

  const handleSelectPreset = useCallback(
    (preset: StylePreset) => {
      const nextSeed = state.geneLocks.structure
        ? state.seed
        : Math.floor(Math.random() * 9000000) + 100000;
      const nextCopySeed = state.geneLocks.copy ? state.copySeed : nextSeed;
      const nextState: AutoLayoutState = {
        ...state,
        seed: nextSeed,
        copySeed: nextCopySeed,
        activePresetId: preset.id,
        presetLang: preset.lang,
        fontEditLang: preset.lang,
        writingDirection: preset.writingDirectionHint ?? 'horizontal',
        textLibrary:
          state.textLibrary === 'custom'
            ? 'custom'
            : preset.lang === 'zh'
            ? 'minimal-zh'
            : 'modern-en',
        toneId: state.geneLocks.tone ? state.toneId : preset.preferredToneId ?? state.toneId,
        customToneHex: state.geneLocks.tone ? state.customToneHex : null,
        gridMode: state.geneLocks.structure ? state.gridMode : preset.gridModeHint ?? state.gridMode,
        fontRoles: {
          display: {
            ...state.fontRoles.display,
            fontFamily: preset.displayFont,
            weight: preset.displayWeight,
            italic: Boolean(preset.displayItalic),
            caseMode: preset.displayCase ?? 'as-is',
            letterSpacing: preset.displayTracking ?? 0,
            lineHeight: preset.displayLeading ?? 1.04,
          },
          support: {
            ...state.fontRoles.support,
            fontFamily: preset.supportFont,
            weight: preset.supportWeight,
            italic: Boolean(preset.supportItalic),
          },
          meta: {
            ...state.fontRoles.meta,
            fontFamily: preset.metaFont,
          },
        },
        textOverrides: {},
      };
      setSelectedBlockId(null);
      pushSnapshot(nextState);
    },
    [pushSnapshot, state]
  );

  const handleKeepCard = useCallback(
    (cardState: AutoLayoutState) => {
      const presetName = allPresets.find((p) => p.id === cardState.activePresetId)?.name ?? 'Card';
      const entry: SavedCard = {
        id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        savedAt: Date.now(),
        label: presetName,
        snapshot: { ...cardState, customImageUrl: null }, // avoid huge base64 quota overflow in localStorage
      };
      const next = [entry, ...savedCards].slice(0, 16);
      setSavedCards(next);
      try {
        localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      showToast(`Pinned "${presetName}" (#${cardState.seed}) to Inspiration Board`);
    },
    [allPresets, savedCards, showToast]
  );

  const handleRestoreCard = useCallback(
    (card: SavedCard) => {
      pushSnapshot({ ...card.snapshot, viewMode: 'single' });
      showToast(`Restored "${card.label}" (#${card.snapshot.seed})`);
    },
    [pushSnapshot, showToast]
  );

  // Gene Remix: fuse Pinned Card's Structure + Current Card's Palette & Fonts!
  const handleRemixCard = useCallback(
    (card: SavedCard) => {
      const remixed: AutoLayoutState = {
        ...state,
        seed: card.snapshot.seed,
        gridMode: card.snapshot.gridMode,
        gridIntensity: card.snapshot.gridIntensity,
        writingDirection: card.snapshot.writingDirection,
        randomSlice: card.snapshot.randomSlice,
        experimentMode: card.snapshot.experimentMode,
        viewMode: 'single',
        textOverrides: {},
      };
      pushSnapshot(remixed);
      showToast(`Remixed "${card.label}" structure × current palette & type`);
    },
    [pushSnapshot, showToast, state]
  );

  const handleDeleteSavedCard = useCallback(
    (id: string) => {
      const next = savedCards.filter((c) => c.id !== id);
      setSavedCards(next);
      try {
        localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    },
    [savedCards]
  );

  const handleSavePreset = useCallback(() => {
    const defaultName = `Style ${customPresets.length + 1}`;
    const name = window.prompt('Save current typography & tone as preset:', defaultName);
    if (!name || !name.trim()) return;

    const newPreset: StylePreset = {
      id: `custom-${Date.now()}`,
      name: name.trim().slice(0, 12),
      lang: state.presetLang,
      displayFont: state.fontRoles.display.fontFamily,
      displayWeight: state.fontRoles.display.weight,
      displayItalic: state.fontRoles.display.italic,
      displayCase: state.fontRoles.display.caseMode,
      displayTracking: state.fontRoles.display.letterSpacing,
      displayLeading: state.fontRoles.display.lineHeight,
      supportFont: state.fontRoles.support.fontFamily,
      supportWeight: state.fontRoles.support.weight,
      supportItalic: state.fontRoles.support.italic,
      metaFont: state.fontRoles.meta.fontFamily,
      preferredToneId: state.toneId,
      gridModeHint: state.gridMode,
      writingDirectionHint: state.writingDirection,
      isCustom: true,
    };

    const nextList = [...customPresets, newPreset];
    setCustomPresets(nextList);
    localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(nextList));
    patchState({ activePresetId: newPreset.id });
    showToast(`Saved preset "${newPreset.name}"`);
  }, [customPresets, patchState, showToast, state]);

  const handleUpdatePreset = useCallback(() => {
    const idx = customPresets.findIndex((p) => p.id === state.activePresetId);
    if (idx === -1) return;
    const updated: StylePreset = {
      ...customPresets[idx],
      displayFont: state.fontRoles.display.fontFamily,
      displayWeight: state.fontRoles.display.weight,
      displayItalic: state.fontRoles.display.italic,
      displayCase: state.fontRoles.display.caseMode,
      displayTracking: state.fontRoles.display.letterSpacing,
      displayLeading: state.fontRoles.display.lineHeight,
      supportFont: state.fontRoles.support.fontFamily,
      supportWeight: state.fontRoles.support.weight,
      supportItalic: state.fontRoles.support.italic,
      metaFont: state.fontRoles.meta.fontFamily,
      preferredToneId: state.toneId,
      gridModeHint: state.gridMode,
      writingDirectionHint: state.writingDirection,
    };
    const nextList = [...customPresets];
    nextList[idx] = updated;
    setCustomPresets(nextList);
    localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(nextList));
    showToast(`Updated preset "${updated.name}"`);
  }, [customPresets, showToast, state]);

  const handleDeleteCustomPreset = useCallback(
    (id: string) => {
      const nextList = customPresets.filter((p) => p.id !== id);
      setCustomPresets(nextList);
      localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(nextList));
      showToast('Deleted custom preset');
    },
    [customPresets, showToast]
  );

  const handlePatchFontRole = useCallback(
    (role: FontRole, patch: Partial<FontRoleSettings>) => {
      patchState({
        fontRoles: {
          ...state.fontRoles,
          [role]: { ...state.fontRoles[role], ...patch },
        },
      });
    },
    [patchState, state.fontRoles]
  );

  const handleUploadLocalFont = useCallback(
    async (file: File) => {
      try {
        const entry = await loadLocalFontFile(file);
        setCustomFonts((prev) => [entry, ...prev]);
        handlePatchFontRole(state.activeFontRole, { fontFamily: entry.family });
        showToast(`Loaded local font "${entry.label}"`);
      } catch {
        showToast('Failed to load font file (use .ttf / .otf / .woff2)');
      }
    },
    [handlePatchFontRole, showToast, state.activeFontRole]
  );

  const handleUpdateTextOverride = useCallback(
    (blockId: string, patch: Partial<CustomTextOverride>) => {
      patchState({
        textOverrides: {
          ...state.textOverrides,
          [blockId]: { ...(state.textOverrides[blockId] ?? {}), ...patch },
        },
      });
    },
    [patchState, state.textOverrides]
  );

  const handleUploadImageFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      const room = MAX_CUSTOM_ARTWORKS - customArtworks.length;
      if (room <= 0) {
        showToast(`My Images is full (${MAX_CUSTOM_ARTWORKS}) · delete a few first`);
        return;
      }
      const batch = files.slice(0, room);
      showToast(`Importing ${batch.length} image${batch.length > 1 ? 's' : ''}...`);

      const entries: ArtworkItem[] = [];
      for (const file of batch) {
        try {
          entries.push(await createArtworkFromFile(file));
        } catch {
          // skip unreadable files
        }
      }
      if (entries.length === 0) {
        showToast('Could not read those image files');
        return;
      }

      const nextPool = [...entries, ...customArtworks];
      setCustomArtworks(nextPool);
      const persisted = persistCustomArtworks(nextPool);
      patchState({
        activeArtworkId: entries[0].id,
        customImageUrl: null,
        extractedColors: entries[0].palette,
        layers: { ...state.layers, image: true },
      });
      showToast(
        persisted
          ? `Added ${entries.length} image${entries.length > 1 ? 's' : ''} · colors extracted`
          : 'Added to pool, but local storage is full — they will vanish after reload'
      );
    },
    [customArtworks, patchState, showToast, state.layers]
  );

  const handleDeleteCustomArtwork = useCallback(
    (id: string) => {
      const nextPool = customArtworks.filter((a) => a.id !== id);
      setCustomArtworks(nextPool);
      persistCustomArtworks(nextPool);
      const patch: Partial<AutoLayoutState> = {};
      if (state.activeArtworkId === id) {
        const fallback = artworks[0];
        patch.activeArtworkId = fallback?.id ?? 'mist';
        patch.customImageUrl = null;
        patch.extractedColors = fallback?.palette ?? state.extractedColors;
      }
      // No custom images left → fall back to the full library instead of drawing from nothing.
      if (nextPool.length === 0 && state.imagePoolMode === 'custom') {
        patch.imagePoolMode = 'all';
      }
      if (Object.keys(patch).length > 0) patchState(patch);
      showToast('Removed image from My Images');
    },
    [
      artworks,
      customArtworks,
      patchState,
      showToast,
      state.activeArtworkId,
      state.extractedColors,
      state.imagePoolMode,
    ]
  );

  const handleSelectArtwork = useCallback(
    (art: ArtworkItem) => {
      patchState({
        activeArtworkId: art.id,
        customImageUrl: null,
        extractedColors: art.palette,
        layers: { ...state.layers, image: true },
      });
      showToast(`Artwork: ${art.name}`);
    },
    [patchState, showToast, state.layers]
  );

  const handleShareLink = useCallback(async () => {
    const hash = encodeStateToHash(state);
    window.history.replaceState(null, '', hash);
    const fullUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(fullUrl);
      showToast('Shareable Seed URL copied to clipboard');
    } catch {
      showToast('Updated URL hash with shareable Seed');
    }
  }, [showToast, state]);

  const handleSwitchViewMode = useCallback(
    (mode: ViewMode) => {
      patchState({ viewMode: mode });
      if (mode !== 'single') setContactSeedBatch((b) => b + 1);
    },
    [patchState]
  );

  const handleExportPng = useCallback(async () => {
    showToast('Rendering 2× high-res PNG...');
    await exportPosterPng(state, layout, activeImageUrl, 2);
    showToast('Exported AutoLayout PNG (2×)');
  }, [activeImageUrl, layout, showToast, state]);

  const handleExportSvg = useCallback(() => {
    exportPosterSvg(state, layout, activeImageUrl);
    showToast('Exported AutoLayout Vector SVG');
  }, [activeImageUrl, layout, showToast, state]);

  const handleUndo = useCallback(() => {
    setHistoryIdx((i) => Math.max(0, i - 1));
  }, []);

  const handleRedo = useCallback(() => {
    setHistoryIdx((i) => Math.min(history.length - 1, i + 1));
  }, [history.length]);

  // Global Studio Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditing) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleDraw();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleShakeFonts();
      } else if (e.key.toLowerCase() === 'k' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleKeepCard(state);
      } else if (e.key.toLowerCase() === 'e' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleExportPng();
      } else if (e.key === '1') {
        handleSwitchViewMode('single');
      } else if (e.key === '2') {
        handleSwitchViewMode('grid-4');
      } else if (e.key === '3') {
        handleSwitchViewMode('grid-9');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleDraw,
    handleExportPng,
    handleKeepCard,
    handleRedo,
    handleShakeFonts,
    handleSwitchViewMode,
    handleUndo,
    state,
  ]);

  return (
    <div
      className={`autolayout-app theme-${state.uiTheme}`}
      style={{ '--accent': state.uiAccent } as React.CSSProperties}
    >
      <div className="al-main-column">
        <TopToolbar
          state={state}
          onPatchState={patchState}
          onSwitchViewMode={handleSwitchViewMode}
          onOpenKit={() => setKitModalOpen(true)}
          onShareLink={handleShareLink}
          onExportPng={handleExportPng}
        />

        <div className="stage-shell">
          {state.viewMode === 'single' ? (
            <PosterCanvas
              state={state}
              layout={layout}
              imageUrl={activeImageUrl}
              selectedBlockId={selectedBlockId}
              onSelectBlock={setSelectedBlockId}
              onUpdateTextOverride={handleUpdateTextOverride}
              onDropImageFile={(file) => {
                void handleUploadImageFiles([file]);
              }}
            />
          ) : (
            <ContactSheetGrid
              variants={contactVariants}
              columns={state.viewMode === 'grid-9' ? 3 : 2}
              artworks={allArtworks}
              saliencyMap={saliencyMap}
              onPromoteVariant={(variant) => {
                pushSnapshot({ ...variant, viewMode: 'single' });
                showToast(`Opened Seed #${variant.seed} in Single Studio`);
              }}
              onPinVariant={handleKeepCard}
            />
          )}

          {toast && <div className="al-toast">{toast}</div>}

          {state.viewMode === 'single' && (
            <div className="stage-status-bar">
              <span>Seed #{state.seed}</span>
              {layout.photoGuardActive && (
                <>
                  <span>·</span>
                  <span className="status-accent">Photo Guard</span>
                </>
              )}
              <span>·</span>
              <span>Space 抽卡</span>
              <span>·</span>
              <span>1/2/3 多宫格</span>
              <span>·</span>
              <span>K 收藏</span>
              <span>·</span>
              <span>E 导出</span>
            </div>
          )}
        </div>

        {/* Bottom Inspiration Board (Keep & Remix Tray) */}
        <SavedBoardTray
          cards={savedCards}
          onKeepCurrent={() => handleKeepCard(state)}
          onRestoreCard={handleRestoreCard}
          onRemixCard={handleRemixCard}
          onDeleteCard={handleDeleteSavedCard}
        />
      </div>

      <SidebarInspector
        state={state}
        presets={allPresets}
        customFonts={customFonts}
        canUndo={historyIdx > 0}
        canRedo={historyIdx < history.length - 1}
        historyIndex={historyIdx}
        historyLength={history.length}
        onDraw={handleDraw}
        onShakeFonts={handleShakeFonts}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onSelectPreset={handleSelectPreset}
        onSavePreset={handleSavePreset}
        onUpdatePreset={handleUpdatePreset}
        onDeleteCustomPreset={handleDeleteCustomPreset}
        onPatchState={patchState}
        onPatchFontRole={handlePatchFontRole}
        onUploadLocalFont={handleUploadLocalFont}
        onOpenImageModal={() => setImageModalOpen(true)}
        onExportPng={handleExportPng}
        onExportSvg={handleExportSvg}
        onResetTextOverrides={() => {
          patchState({ textOverrides: {} });
          setSelectedBlockId(null);
          showToast('Reset manual text edits');
        }}
      />

      <ImagePickerModal
        open={imageModalOpen}
        artworks={artworks}
        customArtworks={customArtworks}
        activeArtworkId={state.activeArtworkId}
        imageLayerOn={state.layers.image}
        imagePoolMode={state.imagePoolMode ?? 'all'}
        onClose={() => setImageModalOpen(false)}
        onSelectArtwork={handleSelectArtwork}
        onUploadFiles={handleUploadImageFiles}
        onDeleteArtwork={handleDeleteCustomArtwork}
        onChangePoolMode={(mode) => patchState({ imagePoolMode: mode })}
        onToggleImageLayer={(enabled) =>
          patchState({ layers: { ...state.layers, image: enabled } })
        }
      />

      <CampaignKitModal
        open={kitModalOpen}
        state={state}
        imageUrl={activeImageUrl}
        saliencyMap={saliencyMap}
        onClose={() => setKitModalOpen(false)}
        onNotify={showToast}
      />
    </div>
  );
};

export default App;
