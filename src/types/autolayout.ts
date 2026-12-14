export type AspectRatioKey = '3:4' | '9:16' | '1:1' | '4:3' | '16:9' | '21:9' | 'custom';

export type PresetLang = 'zh' | 'en';

export type GridMode = 'orthogonal' | 'non-orthogonal' | 'math-curve';

export type AlignMode = 'auto' | 'center' | 'random';

export type WritingDirection = 'horizontal' | 'vertical';

export type ViewMode = 'single' | 'grid-4' | 'grid-9';

export type FontRole = 'display' | 'support' | 'meta';

export type CaseMode = 'as-is' | 'upper' | 'lower' | 'title';

export type ColorMode = 'standard' | 'experiment' | 'single';

export type UiTheme = 'dark' | 'light';

export type TextLibraryKey = 'modern-en' | 'minimal-zh' | 'poetic-bi' | 'swiss-grid' | 'custom';

/** Dimension-level Gene Locks ("Lock & Mutate") */
export interface GeneLocks {
  structure: boolean; // Lock grid skeleton & slot geometry
  tone: boolean;      // Lock color tone / palette
  typography: boolean;// Lock font roles & rhythm
  image: boolean;     // Lock active artwork / image visibility
  copy: boolean;      // Lock headline & poetry copy seed
}

export interface LayerVisibility {
  base: boolean;
  zones: boolean;
  lines: boolean;
  nodes: boolean;
  grid: boolean;
  image: boolean;
  title: boolean;
  small: boolean;
  graphics: boolean;
  decor: boolean;
  dash: boolean;
}

export interface FontRoleSettings {
  fontFamily: string;
  weight: number;
  italic: boolean;
  caseMode: CaseMode;
  sizeScale: number;
  letterSpacing: number;
  lineHeight: number;
  wrapWidth: number;
}

export interface TitleRhythmSettings {
  mainTitleAfterGap: number;
  supportAfterGap: number;
  titleGroupSpacing: number;
  dashThickness: number;
  dashGap: number;
}

export interface CanvasTune {
  contrast: number;
  saturation: number;
  brightness: number;
}

export interface ToneSwatch {
  id: string;
  name: string;
  base: string;
  ink: string;
  mutedInk: string;
  accent: string;
  zoneLight: string;
  zoneDark: string;
  isDark: boolean;
}

export interface StylePreset {
  id: string;
  name: string;
  lang: PresetLang;
  displayFont: string;
  displayWeight: number;
  displayItalic?: boolean;
  displayCase?: CaseMode;
  displayTracking?: number;
  displayLeading?: number;
  supportFont: string;
  supportWeight: number;
  supportItalic?: boolean;
  metaFont: string;
  preferredToneId?: string;
  gridModeHint?: GridMode;
  alignHint?: AlignMode;
  writingDirectionHint?: WritingDirection;
  isCustom?: boolean;
}

export interface CustomFontEntry {
  id: string;
  label: string;
  family: string;
}

export interface CustomTextOverride {
  eyebrow?: string;
  headline?: string;
  support?: string;
  xOffset?: number;
  yOffset?: number;
  widthOverride?: number;
}

/** User-authored copy used when textLibrary === 'custom' */
export interface CustomCopyContent {
  eyebrow: string;
  /** Main headline; line breaks are preserved */
  headline: string;
  support: string;
  /** Micro-copy / poetry, one line per row */
  poetry: string;
}

export interface ArtworkItem {
  id: string;
  name: string;
  category: string;
  dataUrl: string;
  palette: string[];
  /** 'custom' items live in the user's local image pool */
  source?: 'builtin' | 'custom';
}

/** 6x6 Photo Saliency & Luminance Grid for Smart Photo-Aware Layout */
export interface PhotoSaliencyMap {
  cols: number;
  rows: number;
  /** Visual clutter / edge busyness per cell [0..1] (lower = calmer for text) */
  busyness: number[];
  /** Average luminance per cell [0..1] (lower = darker) */
  luminance: number[];
  /** Best calm cell center in normalized coordinates [0..1] */
  quietestCol: number;
  quietestRow: number;
}

export interface SavedCard {
  id: string;
  savedAt: number;
  label: string;
  snapshot: AutoLayoutState;
}

export interface AutoLayoutState {
  seed: number;
  copySeed: number;
  fontShakeSeed: number;
  aspectRatio: AspectRatioKey;
  customRatio: { w: number; h: number };
  zoom: number;
  viewMode: ViewMode;
  unlockText: boolean;
  uiTheme: UiTheme;
  uiAccent: string;

  geneLocks: GeneLocks;

  presetLang: PresetLang;
  activePresetId: string;

  layers: LayerVisibility;
  experimentMode: boolean;
  randomSlice: boolean;
  smartPhotoGuard: boolean;
  writingDirection: WritingDirection;

  canvasTune: CanvasTune;

  gridMode: GridMode;
  gridIntensity: number;
  masterColumns: number;
  masterMargin: 'tight' | 'balanced' | 'generous';

  titleOverallSize: number;
  lockTitleSize: boolean;
  smallTextSize: number;
  largeGroupCount: number;
  smallGroupCount: number;
  smallGroupRelativeSize: number;
  alignMode: AlignMode;
  poetryCount: number;
  poetrySize: number;

  fontsInvolved: number;
  textLibrary: TextLibraryKey;
  customCopyLines: string;
  customCopy?: CustomCopyContent;
  activeFontRole: FontRole;
  fontEditLang: PresetLang;
  fontRoles: Record<FontRole, FontRoleSettings>;
  rhythm: TitleRhythmSettings;

  toneId: string;
  customToneHex: string | null;
  colorMode: ColorMode;

  activeArtworkId: string;
  customImageUrl: string | null;
  extractedColors: string[];
  /** Draw pool for AutoLAYOUT: all images or only the user's own library */
  imagePoolMode: 'all' | 'custom';

  textOverrides: Record<string, CustomTextOverride>;
}

// ---------- Computed Layout Output ----------

export interface LayoutRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LayoutZone {
  id: string;
  rect: LayoutRect;
  fill: string;
  opacity: number;
  stroke?: string;
  strokeOpacity?: number;
  blur?: boolean;
  rotation?: number;
}

export interface LayoutLine {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  dashed?: boolean;
  opacity: number;
  width: number;
}

export interface LayoutCurve {
  id: string;
  d: string;
  dashed?: boolean;
  opacity: number;
  width: number;
}

export interface LayoutNode {
  id: string;
  x: number;
  y: number;
  kind: 'cross' | 'dot' | 'ring' | 'tick-h' | 'tick-v';
  size: number;
  opacity: number;
}

export interface LayoutGridPatch {
  id: string;
  rect: LayoutRect;
  kind: 'dots' | 'crosshatch' | 'lines';
  spacing: number;
  opacity: number;
}

export interface LayoutImageSlice {
  id: string;
  destRect: LayoutRect;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  grayscale?: boolean;
  opacity: number;
}

export interface LayoutTitleBlock {
  id: string;
  kind: 'large' | 'small';
  x: number;
  y: number;
  maxWidth: number;
  align: 'left' | 'center' | 'right';
  eyebrow: string;
  headline: string;
  support: string;
  showDash: boolean;
  dashPosition: 'top' | 'middle' | 'bottom';
  fontScale: number;
  vertical?: boolean;
  scrimOpacity?: number;
  scrimColor?: string;
  inkOverride?: string;
}

export interface LayoutPoetryBlock {
  id: string;
  x: number;
  y: number;
  maxWidth: number;
  align: 'left' | 'center' | 'right';
  lines: string[];
  fontSize: number;
  opacity: number;
  vertical?: boolean;
}

export interface LayoutWatermark {
  text: string;
  x: number;
  y: number;
  fontSize: number;
  rotation: number;
  italic: boolean;
  script: boolean;
  opacity: number;
  fontFamily: string;
}

export type DecorKind =
  | 'swiss-square'
  | 'bracket-mark'
  | 'clover'
  | 'fan'
  | 'seal-zh'
  | 'signature'
  | 'serendipity-badge';

export interface LayoutDecor {
  id: string;
  kind: DecorKind;
  x: number;
  y: number;
  size: number;
  color: string;
  opacity: number;
  label?: string;
}

export interface ResolvedPalette {
  base: string;
  ink: string;
  mutedInk: string;
  accent: string;
  zoneLight: string;
  zoneDark: string;
  lineColor: string;
  isDark: boolean;
}

export interface GeneratedLayout {
  width: number;
  height: number;
  marginX: number;
  marginY: number;
  palette: ResolvedPalette;
  zones: LayoutZone[];
  lines: LayoutLine[];
  curves: LayoutCurve[];
  nodes: LayoutNode[];
  gridPatches: LayoutGridPatch[];
  imageFrame: LayoutRect | null;
  imageFramedInset: boolean;
  imageSlices: LayoutImageSlice[];
  titleBlocks: LayoutTitleBlock[];
  poetryBlocks: LayoutPoetryBlock[];
  watermark: LayoutWatermark | null;
  decors: LayoutDecor[];
  overflowNotice: boolean;
  photoGuardActive: boolean;
}
