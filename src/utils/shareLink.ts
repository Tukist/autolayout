import { AutoLayoutState, CustomCopyContent } from '../types/autolayout';

interface CompactSharePayload {
  s: number;
  cs: number;
  ar: AutoLayoutState['aspectRatio'];
  p: string;
  pl: AutoLayoutState['presetLang'];
  gm: AutoLayoutState['gridMode'];
  gi: number;
  t: string;
  ct: string | null;
  cm: AutoLayoutState['colorMode'];
  wd: AutoLayoutState['writingDirection'];
  em: boolean;
  rs: boolean;
  art: string;
  tl: AutoLayoutState['textLibrary'];
  cc?: CustomCopyContent;
  ipm?: AutoLayoutState['imagePoolMode'];
}

export function encodeStateToHash(state: AutoLayoutState): string {
  const payload: CompactSharePayload = {
    s: state.seed,
    cs: state.copySeed,
    ar: state.aspectRatio,
    p: state.activePresetId,
    pl: state.presetLang,
    gm: state.gridMode,
    gi: state.gridIntensity,
    t: state.toneId,
    ct: state.customToneHex,
    cm: state.colorMode,
    wd: state.writingDirection,
    em: state.experimentMode,
    rs: state.randomSlice,
    art: state.activeArtworkId,
    tl: state.textLibrary,
    cc: state.customCopy,
    ipm: state.imagePoolMode,
  };
  const json = JSON.stringify(payload);
  const b64 = btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `#al=${b64}`;
}

export function decodeStateFromHash(hash: string): Partial<AutoLayoutState> | null {
  if (!hash || !hash.startsWith('#al=')) return null;
  try {
    const raw = hash.slice(4).replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(escape(atob(raw)));
    const p = JSON.parse(json) as Partial<CompactSharePayload>;
    const patch: Partial<AutoLayoutState> = {};
    if (typeof p.s === 'number') patch.seed = p.s;
    if (typeof p.cs === 'number') patch.copySeed = p.cs;
    if (p.ar) patch.aspectRatio = p.ar;
    if (p.p) patch.activePresetId = p.p;
    if (p.pl) patch.presetLang = p.pl;
    if (p.gm) patch.gridMode = p.gm;
    if (typeof p.gi === 'number') patch.gridIntensity = p.gi;
    if (p.t) patch.toneId = p.t;
    if (p.ct !== undefined) patch.customToneHex = p.ct;
    if (p.cm) patch.colorMode = p.cm;
    if (p.wd) patch.writingDirection = p.wd;
    if (typeof p.em === 'boolean') patch.experimentMode = p.em;
    if (typeof p.rs === 'boolean') patch.randomSlice = p.rs;
    if (p.art) patch.activeArtworkId = p.art;
    if (p.tl) patch.textLibrary = p.tl;
    if (p.cc) patch.customCopy = p.cc;
    if (p.ipm) patch.imagePoolMode = p.ipm;
    return patch;
  } catch {
    return null;
  }
}
