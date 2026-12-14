import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Download,
  FileCode2,
  Image as ImageIcon,
  Lock,
  RotateCcw,
  Shuffle,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  AlignMode,
  AutoLayoutState,
  CaseMode,
  ColorMode,
  CustomCopyContent,
  CustomFontEntry,
  FontRole,
  FontRoleSettings,
  GeneLocks,
  GridMode,
  LayerVisibility,
  StylePreset,
  TextLibraryKey,
} from '../types/autolayout';
import { EN_FONTS, ZH_FONTS } from '../data/presets';
import { TONE_SWATCHES } from '../utils/color';

interface SidebarInspectorProps {
  state: AutoLayoutState;
  presets: StylePreset[];
  customFonts: CustomFontEntry[];
  canUndo: boolean;
  canRedo: boolean;
  historyIndex: number;
  historyLength: number;
  onDraw: () => void;
  onShakeFonts: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSelectPreset: (preset: StylePreset) => void;
  onSavePreset: () => void;
  onUpdatePreset: () => void;
  onDeleteCustomPreset: (id: string) => void;
  onPatchState: (patch: Partial<AutoLayoutState>) => void;
  onPatchFontRole: (role: FontRole, patch: Partial<FontRoleSettings>) => void;
  onUploadLocalFont: (file: File) => void;
  onOpenImageModal: () => void;
  onExportPng: () => void;
  onExportSvg: () => void;
  onResetTextOverrides: () => void;
}

const ROW1_LAYERS: Array<{ key: keyof LayerVisibility; label: string }> = [
  { key: 'base', label: 'Base' },
  { key: 'zones', label: 'Zones' },
  { key: 'lines', label: 'Lines' },
  { key: 'nodes', label: 'Nodes' },
  { key: 'grid', label: 'Grid' },
  { key: 'image', label: 'Image' },
];

const ROW2_LAYERS: Array<{ key: keyof LayerVisibility; label: string }> = [
  { key: 'title', label: 'Title' },
  { key: 'small', label: 'Small' },
  { key: 'graphics', label: 'Graphics' },
  { key: 'decor', label: 'Decor' },
  { key: 'dash', label: 'Dash' },
];

const GENE_LOCK_ITEMS: Array<{ key: keyof GeneLocks; label: string; tip: string }> = [
  { key: 'structure', label: '骨架', tip: 'Lock grid structure & slot geometry' },
  { key: 'tone', label: '配色', tip: 'Lock color palette & tone' },
  { key: 'typography', label: '字体', tip: 'Lock font pairing & rhythm' },
  { key: 'image', label: '图片', tip: 'Lock active image & visibility' },
  { key: 'copy', label: '文案', tip: 'Lock headlines & poetry copy' },
];

export const SidebarInspector: React.FC<SidebarInspectorProps> = ({
  state,
  presets,
  customFonts,
  canUndo,
  canRedo,
  historyIndex,
  historyLength,
  onDraw,
  onShakeFonts,
  onUndo,
  onRedo,
  onSelectPreset,
  onSavePreset,
  onUpdatePreset,
  onDeleteCustomPreset,
  onPatchState,
  onPatchFontRole,
  onUploadLocalFont,
  onOpenImageModal,
  onExportPng,
  onExportSvg,
  onResetTextOverrides,
}) => {
  const [presetsExpanded, setPresetsExpanded] = useState(false);
  const [isDrawingPulse, setIsDrawingPulse] = useState(false);
  const fontFileRef = useRef<HTMLInputElement>(null);

  const filteredPresets = presets.filter((p) => p.lang === state.presetLang);
  const visiblePresets = presetsExpanded ? filteredPresets : filteredPresets.slice(0, 20);
  const activePreset = presets.find((p) => p.id === state.activePresetId);

  const activeRoleSettings = state.fontRoles[state.activeFontRole];
  const baseFontOptions = state.fontEditLang === 'zh' ? ZH_FONTS : EN_FONTS;

  const customCopy: CustomCopyContent = {
    eyebrow: 'CUSTOM · 01',
    headline: state.customCopyLines,
    support: '',
    poetry: '',
    ...(state.customCopy ?? {}),
  };

  const patchCustomCopy = (patch: Partial<CustomCopyContent>) => {
    onPatchState({ customCopy: { ...customCopy, ...patch } });
  };

  const triggerDraw = () => {
    setIsDrawingPulse(true);
    onDraw();
    setTimeout(() => setIsDrawingPulse(false), 180);
  };

  const toggleLayer = (key: keyof LayerVisibility) => {
    onPatchState({
      layers: { ...state.layers, [key]: !state.layers[key] },
    });
  };

  const toggleGeneLock = (key: keyof GeneLocks) => {
    onPatchState({
      geneLocks: { ...state.geneLocks, [key]: !state.geneLocks[key] },
    });
  };

  return (
    <aside className="inspector-sidebar">
      {/* 1. Preset Header & Utility Row */}
      <div className="sidebar-top-bar">
        <div className="lang-tabs">
          <button
            type="button"
            className={`lang-tab ${state.presetLang === 'zh' ? 'active' : ''}`}
            onClick={() => onPatchState({ presetLang: 'zh', textLibrary: 'minimal-zh', fontEditLang: 'zh' })}
          >
            <span className="lang-tab-main">Chinese</span>
            <span className="lang-tab-sub">Mixed Preset</span>
          </button>
          <button
            type="button"
            className={`lang-tab ${state.presetLang === 'en' ? 'active' : ''}`}
            onClick={() => onPatchState({ presetLang: 'en', textLibrary: 'modern-en', fontEditLang: 'en' })}
          >
            <span className="lang-tab-main">English</span>
            <span className="lang-tab-sub">English Preset</span>
          </button>
        </div>

        <div className="preset-actions">
          <button type="button" className="mini-action-btn" onClick={onSavePreset} title="Save current style as preset">
            Save as
          </button>
          <button
            type="button"
            className="mini-action-btn"
            onClick={onUpdatePreset}
            disabled={!activePreset?.isCustom}
            title="Update active custom preset"
          >
            Update
          </button>
        </div>
      </div>

      <div className="utility-icon-row">
        <button type="button" className="util-btn" onClick={onOpenImageModal} title="Choose or upload image">
          <ImageIcon size={12} />
          <span>Image</span>
        </button>
        <button type="button" className="util-btn" onClick={onExportPng} title="Export 2x PNG">
          <Download size={12} />
          <span>PNG 2×</span>
        </button>
        <button type="button" className="util-btn" onClick={onExportSvg} title="Export Vector SVG">
          <FileCode2 size={12} />
          <span>SVG</span>
        </button>
        <button
          type="button"
          className="util-btn"
          onClick={onResetTextOverrides}
          title="Reset manual text edits & offsets"
        >
          <RotateCcw size={12} />
          <span>Reset</span>
        </button>
      </div>

      {/* 2. Style Preset Matrix */}
      <div className="preset-section">
        <div className="preset-grid">
          {visiblePresets.map((preset) => {
            const isActive = preset.id === state.activePresetId;
            return (
              <div key={preset.id} className="preset-chip-wrap">
                <button
                  type="button"
                  className={`preset-chip ${isActive ? 'active' : ''}`}
                  onClick={() => onSelectPreset(preset)}
                  title={preset.name}
                >
                  {preset.name}
                </button>
                {preset.isCustom && (
                  <button
                    type="button"
                    className="preset-del-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCustomPreset(preset.id);
                    }}
                    title="Delete custom preset"
                  >
                    <Trash2 size={9} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {filteredPresets.length > 20 && (
          <button
            type="button"
            className="expand-toggle"
            onClick={() => setPresetsExpanded((v) => !v)}
          >
            {presetsExpanded ? (
              <>
                <ChevronUp size={11} /> Collapse
              </>
            ) : (
              <>
                <ChevronDown size={11} /> + Expand ({filteredPresets.length})
              </>
            )}
          </button>
        )}
      </div>

      {/* 3. Hero AutoLayout Draw Button + Gene Locks + History */}
      <div className="hero-draw-block">
        <button
          type="button"
          className={`autolayout-draw-btn ${isDrawingPulse ? 'pulsing' : ''}`}
          onClick={triggerDraw}
          title="Generate new layout respecting active Gene Locks (Space)"
        >
          <span className="al-wordmark">
            <em>Auto</em>
            <strong>LAYOUT</strong>
          </span>
        </button>

        {/* Dimension-Level Gene Lock Bar ("Lock & Mutate") */}
        <div className="gene-lock-bar">
          {GENE_LOCK_ITEMS.map((g) => {
            const locked = state.geneLocks[g.key];
            return (
              <button
                key={g.key}
                type="button"
                className={`gene-pill ${locked ? 'locked' : ''}`}
                onClick={() => toggleGeneLock(g.key)}
                title={g.tip}
              >
                {locked ? <Lock size={9} /> : <Unlock size={9} />}
                <span>{g.label}</span>
              </button>
            );
          })}
        </div>

        <div className="hero-subbar">
          <span className="hero-caption">Structure Meets Chance · AutoLayout 1.0</span>
          <div className="history-arrows">
            <button
              type="button"
              className="hist-btn"
              disabled={!canUndo}
              onClick={onUndo}
              title={`Previous (${historyIndex + 1}/${historyLength})`}
            >
              <ArrowLeft size={12} />
            </button>
            <button
              type="button"
              className="hist-btn"
              disabled={!canRedo}
              onClick={onRedo}
              title="Next"
            >
              <ArrowRight size={12} />
            </button>
          </div>
        </div>
      </div>

      {/* 4. Layer Visibility Pills + Modes */}
      <div className="layers-panel">
        <div className="layer-row">
          {ROW1_LAYERS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`layer-pill ${state.layers[item.key] ? 'active' : ''}`}
              onClick={() => toggleLayer(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="layer-row row2">
          {ROW2_LAYERS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`layer-pill ${state.layers[item.key] ? 'active' : ''}`}
              onClick={() => toggleLayer(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mode-checks">
          <label className="check-item">
            <input
              type="checkbox"
              checked={state.experimentMode}
              onChange={(e) => onPatchState({ experimentMode: e.target.checked })}
            />
            <span>Experiment</span>
          </label>
          <label className="check-item">
            <input
              type="checkbox"
              checked={state.randomSlice}
              onChange={(e) =>
                onPatchState({
                  randomSlice: e.target.checked,
                  layers: e.target.checked ? { ...state.layers, image: true } : state.layers,
                })
              }
            />
            <span>Random slice</span>
          </label>
          <label className="check-item" title="Auto-place text in quietest photo zone with readability scrim">
            <input
              type="checkbox"
              checked={state.smartPhotoGuard}
              onChange={(e) => onPatchState({ smartPhotoGuard: e.target.checked })}
            />
            <span>Photo guard</span>
          </label>
        </div>
      </div>

      {/* 5. Canvas Tune */}
      <section className="inspector-card">
        <div className="card-header">
          <span className="card-title">Canvas Tune</span>
          <button
            type="button"
            className="card-reset"
            onClick={() =>
              onPatchState({ canvasTune: { contrast: 100, saturation: 100, brightness: 100 } })
            }
          >
            Reset
          </button>
        </div>

        <div className="slider-row">
          <span className="sl-label">Contrast</span>
          <input
            type="range"
            min={50}
            max={180}
            value={state.canvasTune.contrast}
            onChange={(e) =>
              onPatchState({
                canvasTune: { ...state.canvasTune, contrast: Number(e.target.value) },
              })
            }
          />
          <span className="sl-val">{state.canvasTune.contrast}%</span>
        </div>

        <div className="slider-row">
          <span className="sl-label">Saturation</span>
          <input
            type="range"
            min={0}
            max={180}
            value={state.canvasTune.saturation}
            onChange={(e) =>
              onPatchState({
                canvasTune: { ...state.canvasTune, saturation: Number(e.target.value) },
              })
            }
          />
          <span className="sl-val">{state.canvasTune.saturation}%</span>
        </div>

        <div className="slider-row">
          <span className="sl-label">Brightness</span>
          <input
            type="range"
            min={55}
            max={150}
            value={state.canvasTune.brightness}
            onChange={(e) =>
              onPatchState({
                canvasTune: { ...state.canvasTune, brightness: Number(e.target.value) },
              })
            }
          />
          <span className="sl-val">{state.canvasTune.brightness}%</span>
        </div>
      </section>

      {/* 6. Grid & Structure */}
      <section className="inspector-card">
        <div className="card-header">
          <span className="card-title">Grid &amp; structure</span>
          <span className="card-readout">Intensity {state.gridIntensity.toFixed(1)}</span>
        </div>

        <div className="slider-row single">
          <input
            type="range"
            min={0.2}
            max={2.0}
            step={0.1}
            value={state.gridIntensity}
            onChange={(e) => onPatchState({ gridIntensity: Number(e.target.value) })}
          />
        </div>

        <div className="segmented-3">
          {(
            [
              { id: 'orthogonal', label: 'Orthogonal' },
              { id: 'non-orthogonal', label: 'Non-orthogonal' },
              { id: 'math-curve', label: 'Math curve' },
            ] as Array<{ id: GridMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              className={`seg-btn ${state.gridMode === m.id ? 'active' : ''}`}
              onClick={() => onPatchState({ gridMode: m.id })}
            >
              {m.label}
            </button>
          ))}
        </div>
      </section>

      {/* 7. Title Group Count & Writing Direction */}
      <section className="inspector-card">
        <div className="card-header">
          <span className="card-title">Title group count</span>
          <span className="card-readout">
            Total {state.largeGroupCount + state.smallGroupCount} 组
          </span>
        </div>

        {/* Horizontal vs Native Vertical CJK */}
        <div className="segmented-2">
          <button
            type="button"
            className={`seg-btn ${state.writingDirection === 'horizontal' ? 'active' : ''}`}
            onClick={() => onPatchState({ writingDirection: 'horizontal' })}
          >
            横排 Horizontal
          </button>
          <button
            type="button"
            className={`seg-btn ${state.writingDirection === 'vertical' ? 'active' : ''}`}
            onClick={() => onPatchState({ writingDirection: 'vertical' })}
          >
            竖排 Vertical
          </button>
        </div>

        <div className="slider-row">
          <span className="sl-label">Title overall size</span>
          <input
            type="range"
            min={0.6}
            max={1.6}
            step={0.05}
            value={state.titleOverallSize}
            onChange={(e) => onPatchState({ titleOverallSize: Number(e.target.value) })}
          />
          <button
            type="button"
            className={`lock-size-pill ${state.lockTitleSize ? 'active' : ''}`}
            onClick={() => onPatchState({ lockTitleSize: !state.lockTitleSize })}
          >
            固定Size
          </button>
        </div>

        <div className="slider-row">
          <span className="sl-label">Small text size</span>
          <input
            type="range"
            min={0.6}
            max={1.5}
            step={0.05}
            value={state.smallTextSize}
            onChange={(e) => onPatchState({ smallTextSize: Number(e.target.value) })}
          />
          <span className="sl-val">{Math.round(state.smallTextSize * 100)}%</span>
        </div>

        <div className="sub-divider" />

        <div className="slider-row">
          <span className="sl-label">Large groups</span>
          <input
            type="range"
            min={1}
            max={3}
            step={1}
            value={state.largeGroupCount}
            onChange={(e) => onPatchState({ largeGroupCount: Number(e.target.value) })}
          />
          <span className="sl-val">{state.largeGroupCount}</span>
        </div>

        <div className="slider-row">
          <span className="sl-label">Small groups</span>
          <input
            type="range"
            min={0}
            max={4}
            step={1}
            value={state.smallGroupCount}
            onChange={(e) => onPatchState({ smallGroupCount: Number(e.target.value) })}
          />
          <span className="sl-val">{state.smallGroupCount}</span>
        </div>

        <div className="slider-row">
          <span className="sl-label">Small rel. size</span>
          <input
            type="range"
            min={25}
            max={85}
            step={5}
            value={state.smallGroupRelativeSize}
            onChange={(e) => onPatchState({ smallGroupRelativeSize: Number(e.target.value) })}
          />
          <span className="sl-val">{state.smallGroupRelativeSize}%</span>
        </div>

        <div className="segmented-3">
          {(
            [
              { id: 'auto', label: 'Auto' },
              { id: 'center', label: 'Center' },
              { id: 'random', label: 'Random' },
            ] as Array<{ id: AlignMode; label: string }>
          ).map((a) => (
            <button
              key={a.id}
              type="button"
              className={`seg-btn ${state.alignMode === a.id ? 'active' : ''}`}
              onClick={() => onPatchState({ alignMode: a.id })}
            >
              {a.label}
            </button>
          ))}
        </div>

        <div className="slider-row" style={{ marginTop: 6 }}>
          <span className="sl-label">Poetry count</span>
          <input
            type="range"
            min={0}
            max={4}
            step={1}
            value={state.poetryCount}
            onChange={(e) => onPatchState({ poetryCount: Number(e.target.value) })}
          />
          <span className="sl-val">{state.poetryCount}</span>
        </div>

        <div className="slider-row">
          <span className="sl-label">Poetry size</span>
          <input
            type="range"
            min={15}
            max={55}
            step={5}
            value={state.poetrySize}
            onChange={(e) => onPatchState({ poetrySize: Number(e.target.value) })}
          />
          <span className="sl-val">{state.poetrySize}%</span>
        </div>
      </section>

      {/* 8. Copy Content (custom text library) */}
      <section className="inspector-card">
        <div className="card-header">
          <span className="card-title">Copy · 文案内容</span>
          <span className="card-readout">
            {state.textLibrary === 'custom' ? '自定义' : '预设库'}
          </span>
        </div>

        <div className="select-row">
          <span className="sl-label">Text library</span>
          <select
            value={state.textLibrary}
            onChange={(e) => onPatchState({ textLibrary: e.target.value as TextLibraryKey })}
          >
            <option value="modern-en">现代English</option>
            <option value="minimal-zh">极简中文</option>
            <option value="poetic-bi">双语诗学 Bilingual</option>
            <option value="swiss-grid">瑞士网格 Swiss</option>
            <option value="custom">自定义文案 Custom</option>
          </select>
        </div>

        {state.textLibrary === 'custom' && (
          <div className="copy-editor">
            <label className="copy-field">
              <span>眉标 Eyebrow</span>
              <input
                type="text"
                value={customCopy.eyebrow}
                placeholder="例：C-05 / 序 · 01"
                onChange={(e) => patchCustomCopy({ eyebrow: e.target.value })}
              />
            </label>

            <label className="copy-field">
              <span>主标题 Headline</span>
              <textarea
                className="custom-copy-textarea"
                rows={3}
                value={customCopy.headline}
                placeholder={'每行一个换行\n例：在结构中\n发现偶然'}
                onChange={(e) => patchCustomCopy({ headline: e.target.value })}
              />
            </label>

            <label className="copy-field">
              <span>副标题 Support</span>
              <input
                type="text"
                value={customCopy.support}
                placeholder="例：Structure Meets Chance"
                onChange={(e) => patchCustomCopy({ support: e.target.value })}
              />
            </label>

            <label className="copy-field">
              <span>诗意小字 Poetry</span>
              <textarea
                className="custom-copy-textarea"
                rows={3}
                value={customCopy.poetry}
                placeholder={'每行一句，可留空\n例：每一次开始\n都值得被留白'}
                onChange={(e) => patchCustomCopy({ poetry: e.target.value })}
              />
            </label>

            <div className="copy-hint">
              主标题按回车换行；诗意小字每行一句。改完立即生效，抽卡时文案保持不变。
            </div>
          </div>
        )}
      </section>

      {/* 9. Font Style & Local Font Loader */}
      <section className="inspector-card">
        <div className="card-header">
          <span className="card-title">Font style</span>
          <button
            type="button"
            className="card-reset"
            onClick={() => fontFileRef.current?.click()}
            title="Import local .ttf / .otf / .woff2 font"
          >
            <Upload size={10} style={{ marginRight: 3, verticalAlign: -1 }} />
            导入字体
          </button>
          <input
            ref={fontFileRef}
            type="file"
            accept=".ttf,.otf,.woff,.woff2"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadLocalFont(f);
              e.target.value = '';
            }}
          />
        </div>

        <button type="button" className="shake-btn" onClick={onShakeFonts} title="Shuffle fonts & rhythm (S)">
          <Shuffle size={12} />
          <span>Shake</span>
        </button>

        <div className="slider-row" style={{ marginTop: 8 }}>
          <span className="sl-label">Fonts involved</span>
          <input
            type="range"
            min={1}
            max={3}
            step={1}
            value={state.fontsInvolved}
            onChange={(e) => onPatchState({ fontsInvolved: Number(e.target.value) })}
          />
          <span className="sl-val">{state.fontsInvolved}</span>
        </div>

        <div className="role-tabs">
          {(
            [
              { id: 'display', label: 'Display 主标题' },
              { id: 'support', label: 'Support 辅助' },
              { id: 'meta', label: 'Meta 标注' },
            ] as Array<{ id: FontRole; label: string }>
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              className={`role-tab ${state.activeFontRole === r.id ? 'active' : ''}`}
              onClick={() => onPatchState({ activeFontRole: r.id })}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="sub-lang-tabs">
          <button
            type="button"
            className={`sub-lang-btn ${state.fontEditLang === 'zh' ? 'active' : ''}`}
            onClick={() => onPatchState({ fontEditLang: 'zh' })}
          >
            中文
          </button>
          <button
            type="button"
            className={`sub-lang-btn ${state.fontEditLang === 'en' ? 'active' : ''}`}
            onClick={() => onPatchState({ fontEditLang: 'en' })}
          >
            English
          </button>
        </div>

        <div className="select-row">
          <span className="sl-label">Font</span>
          <select
            value={activeRoleSettings.fontFamily}
            onChange={(e) => onPatchFontRole(state.activeFontRole, { fontFamily: e.target.value })}
          >
            {customFonts.length > 0 && (
              <optgroup label="Imported Local Fonts">
                {customFonts.map((cf) => (
                  <option key={cf.id} value={cf.family}>
                    {cf.label}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label={state.fontEditLang === 'zh' ? 'Chinese Fonts' : 'Editorial Fonts'}>
              {baseFontOptions.map((f) => (
                <option key={f.label} value={f.family}>
                  {f.label}
                </option>
              ))}
            </optgroup>
            {!baseFontOptions.some((f) => f.family === activeRoleSettings.fontFamily) &&
              !customFonts.some((f) => f.family === activeRoleSettings.fontFamily) && (
                <option value={activeRoleSettings.fontFamily}>Current Preset Font</option>
              )}
          </select>
        </div>

        <div className="select-row dual">
          <span className="sl-label">Weight</span>
          <select
            value={activeRoleSettings.weight}
            onChange={(e) => onPatchFontRole(state.activeFontRole, { weight: Number(e.target.value) })}
          >
            {[200, 300, 400, 500, 600, 700, 800, 900].map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={`italic-pill ${activeRoleSettings.italic ? 'active' : ''}`}
            onClick={() =>
              onPatchFontRole(state.activeFontRole, { italic: !activeRoleSettings.italic })
            }
          >
            <em>Italic</em>
          </button>
        </div>

        <div className="select-row">
          <span className="sl-label">Case</span>
          <select
            value={activeRoleSettings.caseMode}
            onChange={(e) =>
              onPatchFontRole(state.activeFontRole, { caseMode: e.target.value as CaseMode })
            }
          >
            <option value="as-is">As-is 原样</option>
            <option value="upper">UPPERCASE</option>
            <option value="lower">lowercase</option>
            <option value="title">Title Case</option>
          </select>
        </div>

        <div className="slider-row">
          <span className="sl-label">Size scale</span>
          <input
            type="range"
            min={0.6}
            max={1.6}
            step={0.05}
            value={activeRoleSettings.sizeScale}
            onChange={(e) =>
              onPatchFontRole(state.activeFontRole, { sizeScale: Number(e.target.value) })
            }
          />
          <span className="sl-val">{Math.round(activeRoleSettings.sizeScale * 100)}%</span>
        </div>

        <div className="slider-row">
          <span className="sl-label">Letter spacing</span>
          <input
            type="range"
            min={-0.06}
            max={0.3}
            step={0.01}
            value={activeRoleSettings.letterSpacing}
            onChange={(e) =>
              onPatchFontRole(state.activeFontRole, { letterSpacing: Number(e.target.value) })
            }
          />
          <span className="sl-val">{activeRoleSettings.letterSpacing.toFixed(2)}em</span>
        </div>

        <div className="slider-row">
          <span className="sl-label">Line height</span>
          <input
            type="range"
            min={0.85}
            max={1.7}
            step={0.05}
            value={activeRoleSettings.lineHeight}
            onChange={(e) =>
              onPatchFontRole(state.activeFontRole, { lineHeight: Number(e.target.value) })
            }
          />
          <span className="sl-val">{activeRoleSettings.lineHeight.toFixed(2)}x</span>
        </div>

        <div className="slider-row">
          <span className="sl-label">Wrap width</span>
          <input
            type="range"
            min={0.4}
            max={1.0}
            step={0.05}
            value={activeRoleSettings.wrapWidth}
            onChange={(e) =>
              onPatchFontRole(state.activeFontRole, { wrapWidth: Number(e.target.value) })
            }
          />
          <span className="sl-val">{Math.round(activeRoleSettings.wrapWidth * 100)}%</span>
        </div>

        <div className="rhythm-heading">TITLE GROUP RHYTHM · 标题组节奏</div>

        <div className="slider-row">
          <span className="sl-label">Main title gap</span>
          <input
            type="range"
            min={0}
            max={48}
            step={2}
            value={state.rhythm.mainTitleAfterGap}
            onChange={(e) =>
              onPatchState({
                rhythm: { ...state.rhythm, mainTitleAfterGap: Number(e.target.value) },
              })
            }
          />
          <span className="sl-val">{state.rhythm.mainTitleAfterGap}</span>
        </div>

        <div className="slider-row">
          <span className="sl-label">Support gap</span>
          <input
            type="range"
            min={0}
            max={36}
            step={2}
            value={state.rhythm.supportAfterGap}
            onChange={(e) =>
              onPatchState({
                rhythm: { ...state.rhythm, supportAfterGap: Number(e.target.value) },
              })
            }
          />
          <span className="sl-val">{state.rhythm.supportAfterGap}</span>
        </div>

        <div className="slider-row">
          <span className="sl-label">Group spacing</span>
          <input
            type="range"
            min={0}
            max={60}
            step={2}
            value={state.rhythm.titleGroupSpacing}
            onChange={(e) =>
              onPatchState({
                rhythm: { ...state.rhythm, titleGroupSpacing: Number(e.target.value) },
              })
            }
          />
          <span className="sl-val">{state.rhythm.titleGroupSpacing}</span>
        </div>

        <div className="slider-row">
          <span className="sl-label">DASH粗细</span>
          <input
            type="range"
            min={1}
            max={8}
            step={0.5}
            value={state.rhythm.dashThickness}
            onChange={(e) =>
              onPatchState({
                rhythm: { ...state.rhythm, dashThickness: Number(e.target.value) },
              })
            }
          />
          <span className="sl-val">{state.rhythm.dashThickness}px</span>
        </div>

        <div className="slider-row">
          <span className="sl-label">DASH间隔</span>
          <input
            type="range"
            min={4}
            max={28}
            step={2}
            value={state.rhythm.dashGap}
            onChange={(e) =>
              onPatchState({
                rhythm: { ...state.rhythm, dashGap: Number(e.target.value) },
              })
            }
          />
          <span className="sl-val">{state.rhythm.dashGap}</span>
        </div>
      </section>

      {/* 9. Tone & Extracted Color */}
      <section className="inspector-card">
        <div className="card-header">
          <span className="card-title">Tone</span>
        </div>

        <div className="tone-swatch-grid">
          {TONE_SWATCHES.map((sw) => {
            const active = !state.customToneHex && state.toneId === sw.id;
            return (
              <button
                key={sw.id}
                type="button"
                className={`tone-dot ${active ? 'active' : ''}`}
                style={{ backgroundColor: sw.base }}
                onClick={() => onPatchState({ toneId: sw.id, customToneHex: null })}
                title={sw.name}
              />
            );
          })}
          <label className={`tone-dot rainbow ${state.customToneHex ? 'active' : ''}`} title="Custom color">
            <input
              type="color"
              value={state.customToneHex ?? '#3CE09B'}
              onChange={(e) => onPatchState({ customToneHex: e.target.value })}
            />
          </label>
        </div>

        <div className="extracted-block">
          <div className="extracted-header">
            <span>Extracted color</span>
            <button type="button" className="card-reset" onClick={onOpenImageModal}>
              Source
            </button>
          </div>
          <div className="extracted-dots">
            {state.extractedColors.map((hex, i) => (
              <button
                key={`${hex}-${i}`}
                type="button"
                className={`tone-dot small ${state.customToneHex === hex ? 'active' : ''}`}
                style={{ backgroundColor: hex }}
                onClick={() => onPatchState({ customToneHex: hex })}
                title={`Apply extracted ${hex}`}
              />
            ))}
          </div>

          <div className="color-mode-row">
            {(
              [
                { id: 'standard', label: 'Standard' },
                { id: 'experiment', label: 'Experiment' },
                { id: 'single', label: 'Single color' },
              ] as Array<{ id: ColorMode; label: string }>
            ).map((cm) => (
              <label key={cm.id} className="radio-item">
                <input
                  type="radio"
                  name="colorMode"
                  checked={state.colorMode === cm.id}
                  onChange={() => onPatchState({ colorMode: cm.id })}
                />
                <span>{cm.label}</span>
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* 10. Grid System (MASTER) */}
      <section className="inspector-card">
        <div className="card-header">
          <span className="card-title">Grid system</span>
          <span className="master-tag">MASTER</span>
        </div>

        <div className="select-row">
          <span className="sl-label">Columns</span>
          <div className="mini-pill-group">
            {[0, 3, 4, 6, 8].map((col) => (
              <button
                key={col}
                type="button"
                className={`mini-pill ${state.masterColumns === col ? 'active' : ''}`}
                onClick={() => onPatchState({ masterColumns: col })}
              >
                {col === 0 ? 'Auto' : col}
              </button>
            ))}
          </div>
        </div>

        <div className="select-row" style={{ marginTop: 6 }}>
          <span className="sl-label">Margin</span>
          <div className="mini-pill-group">
            {(['tight', 'balanced', 'generous'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`mini-pill ${state.masterMargin === m ? 'active' : ''}`}
                onClick={() => onPatchState({ masterMargin: m })}
              >
                {m === 'tight' ? 'Tight' : m === 'balanced' ? 'Balanced' : 'Wide'}
              </button>
            ))}
          </div>
        </div>
      </section>
    </aside>
  );
};
