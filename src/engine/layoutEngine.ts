import {
  AspectRatioKey,
  AutoLayoutState,
  DecorKind,
  GeneratedLayout,
  LayoutCurve,
  LayoutDecor,
  LayoutGridPatch,
  LayoutImageSlice,
  LayoutLine,
  LayoutNode,
  LayoutPoetryBlock,
  LayoutRect,
  LayoutTitleBlock,
  LayoutWatermark,
  LayoutZone,
  PhotoSaliencyMap,
} from '../types/autolayout';
import { TEXT_LIBRARIES } from '../data/presets';
import { resolvePalette } from '../utils/color';
import { hashMix, SeededRNG } from '../utils/prng';
import { sampleRegionSaliency } from '../utils/saliency';

export function getCanvasDimensions(
  ratio: AspectRatioKey,
  customRatio: { w: number; h: number }
): { width: number; height: number } {
  switch (ratio) {
    case '3:4':
      return { width: 900, height: 1200 };
    case '9:16':
      return { width: 720, height: 1280 };
    case '1:1':
      return { width: 1000, height: 1000 };
    case '4:3':
      return { width: 1120, height: 840 };
    case '16:9':
      return { width: 1280, height: 720 };
    case '21:9':
      return { width: 1400, height: 600 };
    case 'custom': {
      const w = Math.max(1, customRatio.w);
      const h = Math.max(1, customRatio.h);
      const maxDim = 1280;
      if (w >= h) {
        return { width: maxDim, height: Math.round((maxDim * h) / w) };
      }
      return { width: Math.round((maxDim * w) / h), height: maxDim };
    }
  }
}

export function applyCaseMode(text: string, mode: 'as-is' | 'upper' | 'lower' | 'title'): string {
  if (mode === 'upper') return text.toUpperCase();
  if (mode === 'lower') return text.toLowerCase();
  if (mode === 'title') {
    return text.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return text;
}

/** Recursive Harmonic BSP subdivision generating balanced Swiss/editorial zones */
function buildHarmonicBspCells(rect: LayoutRect, depth: number, rng: SeededRNG): LayoutRect[] {
  if (depth <= 0 || rect.w < 170 || rect.h < 170) return [rect];
  const splitVertical =
    rect.w / rect.h > 1.35 ? true : rect.h / rect.w > 1.35 ? false : rng.chance(0.5);
  const ratio = rng.pick([0.382, 0.618, 0.333, 0.667, 0.42, 0.58]);

  if (splitVertical) {
    const w1 = rect.w * ratio;
    const left: LayoutRect = { x: rect.x, y: rect.y, w: w1, h: rect.h };
    const right: LayoutRect = { x: rect.x + w1, y: rect.y, w: rect.w - w1, h: rect.h };
    return [
      ...(rng.chance(0.68) ? buildHarmonicBspCells(left, depth - 1, rng) : [left]),
      ...(rng.chance(0.68) ? buildHarmonicBspCells(right, depth - 1, rng) : [right]),
    ];
  } else {
    const h1 = rect.h * ratio;
    const top: LayoutRect = { x: rect.x, y: rect.y, w: rect.w, h: h1 };
    const bottom: LayoutRect = { x: rect.x, y: rect.y + h1, w: rect.w, h: rect.h - h1 };
    return [
      ...(rng.chance(0.68) ? buildHarmonicBspCells(top, depth - 1, rng) : [top]),
      ...(rng.chance(0.68) ? buildHarmonicBspCells(bottom, depth - 1, rng) : [bottom]),
    ];
  }
}

/** Legacy positional textarea → structured copy (kept so old saved cards still render). */
function legacyCustomCopy(raw: string) {
  const lines = (raw || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    eyebrow: 'CUSTOM · 01',
    headline: lines.slice(0, 2).join('\n') || 'Structure Meets\nChance',
    support: lines[2] ?? 'AUTOLAYOUT EDITION 1.0',
    poetry: lines.slice(3).join('\n'),
  };
}

function getPoolForState(state: AutoLayoutState) {
  if (state.textLibrary === 'custom') {
    const copy = { ...legacyCustomCopy(state.customCopyLines), ...(state.customCopy ?? {}) };
    const headline = copy.headline.trim() || 'Structure Meets\nChance';
    const support = copy.support.trim();
    const eyebrow = copy.eyebrow.trim() || 'CUSTOM · 01';
    const poetryLines = copy.poetry
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const fallbackLine = support || headline.split('\n')[0];

    return {
      large: [{ eyebrow, headline, support }],
      // Secondary text block: use the support line when provided, else the first headline line.
      small: [{ eyebrow, headline: fallbackLine, support: '' }],
      poetry: [poetryLines.length > 0 ? poetryLines : [fallbackLine]],
    };
  }
  return TEXT_LIBRARIES[state.textLibrary];
}

export function generateLayout(
  state: AutoLayoutState,
  saliencyMap?: PhotoSaliencyMap | null
): GeneratedLayout {
  const { width, height } = getCanvasDimensions(state.aspectRatio, state.customRatio);
  const isWide = width / height > 1.25;
  const rng = new SeededRNG(hashMix(state.seed, 101));
  const copyRng = new SeededRNG(hashMix(state.copySeed, 777));
  const palette = resolvePalette(state.toneId, state.customToneHex, state.colorMode);

  const marginScale =
    state.masterMargin === 'tight' ? 0.048 : state.masterMargin === 'generous' ? 0.1 : 0.072;
  const marginX = Math.round(Math.min(width, height) * marginScale);
  const marginY = Math.round(Math.min(width, height) * marginScale);
  const innerX = marginX;
  const innerY = marginY;
  const innerW = width - marginX * 2;
  const innerH = height - marginY * 2;

  const intensity = Math.max(0.2, Math.min(2.0, state.gridIntensity));
  const exp = state.experimentMode;
  const isVerticalMode = state.writingDirection === 'vertical';

  // ---------- 1. Harmonic Axis Divisions + BSP Cells ----------
  const colCount =
    state.masterColumns > 0
      ? state.masterColumns
      : isWide
      ? rng.pick([4, 5, 6])
      : rng.pick([3, 4, 5, 6]);
  const rowCount = isWide ? rng.pick([3, 4]) : rng.pick([4, 5, 6]);

  const xStops: number[] = [innerX];
  const yStops: number[] = [innerY];

  if (state.gridMode === 'orthogonal') {
    const useHarmonic = rng.chance(0.55);
    if (useHarmonic && state.masterColumns === 0) {
      const splits = rng.pick([
        [0.24, 0.5, 0.76],
        [0.32, 0.618, 0.82],
        [0.2, 0.382, 0.68],
        [0.28, 0.52, 0.75],
      ]);
      for (const s of splits) xStops.push(innerX + innerW * s);
    } else {
      for (let i = 1; i < colCount; i++) {
        xStops.push(innerX + (innerW * i) / colCount);
      }
    }
    const rSplits = rng.pick([
      [0.22, 0.46, 0.74],
      [0.34, 0.618, 0.84],
      [0.28, 0.55, 0.78],
      [0.18, 0.44, 0.68, 0.86],
    ]);
    for (const s of rSplits) yStops.push(innerY + innerH * s);
  } else {
    let accX = 0;
    const rawW: number[] = [];
    for (let i = 0; i < colCount; i++) {
      rawW.push(rng.range(0.65, 1.55));
      accX += rawW[i];
    }
    let curX = innerX;
    for (let i = 0; i < colCount - 1; i++) {
      curX += (innerW * rawW[i]) / accX;
      xStops.push(curX);
    }
    let accY = 0;
    const rawH: number[] = [];
    for (let i = 0; i < rowCount; i++) {
      rawH.push(rng.range(0.65, 1.6));
      accY += rawH[i];
    }
    let curY = innerY;
    for (let i = 0; i < rowCount - 1; i++) {
      curY += (innerH * rawH[i]) / accY;
      yStops.push(curY);
    }
  }
  xStops.push(innerX + innerW);
  yStops.push(innerY + innerH);

  const bspDepth = intensity >= 1.3 ? 3 : 2;
  const bspCells = buildHarmonicBspCells(
    { x: innerX, y: innerY, w: innerW, h: innerH },
    bspDepth,
    rng
  );

  // ---------- 2. Image Framing & Random Slice ----------
  let imageFrame: LayoutRect | null = null;
  let imageFramedInset = false;
  const imageSlices: LayoutImageSlice[] = [];

  if (state.layers.image) {
    if (state.randomSlice) {
      const horizontal = !isWide || rng.chance(0.65);
      const sliceCount = rng.int(2, 3);
      const bandGap = Math.round((horizontal ? innerH : innerW) * rng.range(0.06, 0.14));

      if (horizontal) {
        let cursorY = rng.chance(0.4) ? 0 : innerY;
        const totalAvail = (cursorY === 0 ? height * 0.74 : innerH * 0.78) - bandGap * (sliceCount - 1);
        const rawHeights = Array.from({ length: sliceCount }, () => rng.range(0.7, 1.4));
        const sumH = rawHeights.reduce((a, b) => a + b, 0);
        const startX = rng.pick([0, innerX, xStops[1] ?? innerX]);
        const sliceW = rng.pick([width - startX * 2, innerW * rng.range(0.62, 0.88), width * 0.76]);

        for (let i = 0; i < sliceCount; i++) {
          const sh = (totalAvail * rawHeights[i]) / sumH;
          const jitterX = rng.chance(0.35) ? rng.range(-24, 28) : 0;
          imageSlices.push({
            id: `slice-${i}`,
            destRect: {
              x: Math.max(0, Math.min(width - sliceW, startX + jitterX)),
              y: cursorY,
              w: sliceW,
              h: sh,
            },
            cropX: rng.range(0, 0.18),
            cropY: i / sliceCount,
            cropW: rng.range(0.72, 1.0),
            cropH: Math.min(1 - i / sliceCount, 1 / sliceCount + 0.12),
            grayscale: i === 0 && rng.chance(0.55),
            opacity: 1,
          });
          cursorY += sh + bandGap;
        }
      } else {
        let cursorX = innerX;
        const totalAvail = innerW * 0.82 - bandGap * (sliceCount - 1);
        const sw = totalAvail / sliceCount;
        for (let i = 0; i < sliceCount; i++) {
          const sy = rng.range(0, innerY * 1.4);
          const sh = height - sy - rng.range(0, innerY * 1.4);
          imageSlices.push({
            id: `slice-${i}`,
            destRect: { x: cursorX, y: sy, w: sw, h: sh },
            cropX: i / sliceCount,
            cropY: rng.range(0, 0.15),
            cropW: 1 / sliceCount,
            cropH: 0.85,
            grayscale: i === 1 && rng.chance(0.45),
            opacity: 1,
          });
          cursorX += sw + bandGap;
        }
      }
    } else {
      const imageArchetype = rng.pick(
        state.gridMode === 'non-orthogonal' ? [0, 0, 1, 2] : [2, 0, 1, 2]
      );
      if (imageArchetype === 0) {
        imageFrame = { x: 0, y: 0, w: width, h: height };
        imageFramedInset = true;
      } else if (imageArchetype === 1) {
        imageFrame = { x: 0, y: 0, w: width, h: height };
        imageFramedInset = false;
      } else {
        // Pick a harmonic BSP cell for crisp asymmetric crop
        const candidate = rng.pick(bspCells);
        imageFrame = {
          x: candidate.x,
          y: candidate.y,
          w: Math.max(innerW * 0.3, candidate.w),
          h: Math.max(innerH * 0.28, candidate.h),
        };
      }
    }
  }

  // ---------- 3. Structural Zones (Tinted / Frosted Panels) ----------
  const zones: LayoutZone[] = [];
  if (state.layers.zones) {
    if (state.layers.image && !state.randomSlice && imageFramedInset) {
      const padL = rng.range(0.04, 0.13) * width;
      const padR = rng.range(0.04, 0.11) * width;
      const padT = rng.range(0.035, 0.08) * height;
      const padB = rng.range(0.035, 0.07) * height;
      const panelRect: LayoutRect = {
        x: padL,
        y: padT,
        w: width - padL - padR,
        h: height - padT - padB,
      };
      zones.push({
        id: 'zone-inset-main',
        rect: panelRect,
        fill: palette.base,
        opacity: exp ? 0.86 : 0.94,
        blur: true,
      });
      const splitY = panelRect.y + panelRect.h * rng.range(0.38, 0.56);
      zones.push({
        id: 'zone-inset-sub',
        rect: {
          x: panelRect.x,
          y: splitY,
          w: panelRect.w,
          h: panelRect.y + panelRect.h - splitY,
        },
        fill: palette.zoneDark,
        opacity: 0.42,
      });
    } else if (state.layers.image && !state.randomSlice && imageFrame && imageFrame.w === width) {
      const onRight = saliencyMap
        ? saliencyMap.quietestCol >= saliencyMap.cols / 2
        : rng.chance(0.65);
      const colW = width * (isWide ? rng.range(0.26, 0.35) : rng.range(0.36, 0.48));
      zones.push({
        id: 'zone-side-band',
        rect: { x: onRight ? width - colW : 0, y: 0, w: colW, h: height },
        fill: palette.isDark ? palette.base : '#101815',
        opacity: 0.78,
        blur: true,
      });
    } else {
      const shuffledBsp = rng.shuffle(bspCells);
      const zoneCount = Math.max(1, Math.min(shuffledBsp.length, Math.round(1.5 + intensity * 1.1)));
      for (let i = 0; i < zoneCount; i++) {
        const cell = shuffledBsp[i];
        const isLight = i % 2 === 0;
        const rot =
          state.gridMode === 'non-orthogonal' && exp && i === zoneCount - 1
            ? rng.range(-6, 6)
            : 0;
        zones.push({
          id: `zone-${i}`,
          rect: cell,
          fill: isLight ? palette.zoneLight : palette.zoneDark,
          opacity: rng.range(0.28, 0.62),
          rotation: rot,
        });
      }
      if (rng.chance(0.65)) {
        const verticalBar = isWide || rng.chance(0.5);
        zones.push({
          id: 'zone-accent-bar',
          rect: verticalBar
            ? {
                x: innerX + innerW * rng.range(0.14, 0.34),
                y: innerY + innerH * 0.06,
                w: Math.max(24, innerW * rng.range(0.03, 0.065)),
                h: innerH * rng.range(0.65, 0.88),
              }
            : {
                x: 0,
                y: yStops[Math.min(yStops.length - 2, 2)] - 18,
                w: width,
                h: Math.max(28, height * rng.range(0.04, 0.07)),
              },
          fill: palette.zoneDark,
          opacity: 0.45,
        });
      }
    }
  }

  // ---------- 4. Lines & Math Curves ----------
  const lines: LayoutLine[] = [];
  const curves: LayoutCurve[] = [];

  if (state.layers.lines) {
    const lineAlpha = Math.min(0.45, 0.14 + intensity * 0.1);

    if (rng.chance(0.78)) {
      lines.push(
        { id: 'margin-t', x1: innerX, y1: innerY, x2: innerX + innerW, y2: innerY, opacity: lineAlpha * 0.7, width: 0.75 },
        { id: 'margin-b', x1: innerX, y1: innerY + innerH, x2: innerX + innerW, y2: innerY + innerH, opacity: lineAlpha * 0.7, width: 0.75 },
        { id: 'margin-l', x1: innerX, y1: innerY, x2: innerX, y2: innerY + innerH, opacity: lineAlpha * 0.6, width: 0.75 },
        { id: 'margin-r', x1: innerX + innerW, y1: innerY, x2: innerX + innerW, y2: innerY + innerH, opacity: lineAlpha * 0.6, width: 0.75 }
      );
    }

    const maxLines = Math.max(2, Math.round(intensity * 4));
    for (let i = 1; i < xStops.length - 1 && i <= maxLines; i++) {
      if (rng.chance(0.65 + intensity * 0.15)) {
        lines.push({
          id: `v-${i}`,
          x1: xStops[i],
          y1: innerY,
          x2: xStops[i],
          y2: innerY + innerH,
          dashed: rng.chance(0.32),
          opacity: lineAlpha,
          width: 0.75,
        });
      }
    }
    for (let j = 1; j < yStops.length - 1 && j <= maxLines; j++) {
      if (rng.chance(0.65 + intensity * 0.15)) {
        lines.push({
          id: `h-${j}`,
          x1: innerX,
          y1: yStops[j],
          x2: innerX + innerW,
          y2: yStops[j],
          dashed: rng.chance(0.28),
          opacity: lineAlpha,
          width: 0.75,
        });
      }
    }

    if (state.gridMode === 'non-orthogonal') {
      const diagCount = Math.max(1, Math.round(intensity * 2));
      for (let d = 0; d < diagCount; d++) {
        const yA = rng.range(innerY, innerY + innerH * 0.5);
        const yB = rng.range(innerY + innerH * 0.4, innerY + innerH);
        lines.push({
          id: `diag-${d}`,
          x1: innerX,
          y1: d % 2 === 0 ? yA : yB,
          x2: innerX + innerW,
          y2: d % 2 === 0 ? yB : yA,
          dashed: d > 0,
          opacity: lineAlpha * 0.9,
          width: 0.8,
        });
      }
    }

    if (state.gridMode === 'math-curve') {
      const cx = innerX + innerW * rng.range(0.32, 0.68);
      const cy = innerY + innerH * rng.range(0.28, 0.72);
      const rMain = Math.min(width, height) * rng.range(0.38, 0.68);
      const rSub = rMain * 0.618;

      curves.push(
        {
          id: 'circle-main',
          d: `M ${cx - rMain} ${cy} A ${rMain} ${rMain} 0 1 0 ${cx + rMain} ${cy} A ${rMain} ${rMain} 0 1 0 ${cx - rMain} ${cy}`,
          opacity: lineAlpha * 1.15,
          width: 0.85,
        },
        {
          id: 'circle-golden',
          d: `M ${cx - rSub} ${cy - rSub * 0.35} A ${rSub} ${rSub} 0 1 0 ${cx + rSub} ${cy - rSub * 0.35} A ${rSub} ${rSub} 0 1 0 ${cx - rSub} ${cy - rSub * 0.35}`,
          dashed: true,
          opacity: lineAlpha * 0.85,
          width: 0.75,
        },
        {
          id: 'bezier-sweep-1',
          d: `M ${innerX} ${innerY + innerH * rng.range(0.15, 0.4)} Q ${cx} ${innerY + innerH * rng.range(0.65, 0.95)}, ${innerX + innerW} ${innerY + innerH * rng.range(0.1, 0.45)}`,
          opacity: lineAlpha * 1.05,
          width: 0.9,
        }
      );

      if (intensity >= 0.85) {
        const rSmall = Math.min(innerW, innerH) * 0.14;
        const sx = innerX + innerW * rng.range(0.18, 0.42);
        const sy = innerY + innerH * rng.range(0.16, 0.34);
        curves.push({
          id: 'circle-orbit',
          d: `M ${sx - rSmall} ${sy} A ${rSmall} ${rSmall} 0 1 0 ${sx + rSmall} ${sy} A ${rSmall} ${rSmall} 0 1 0 ${sx - rSmall} ${sy}`,
          opacity: lineAlpha * 0.95,
          width: 0.75,
        });
      }
    }
  }

  // ---------- 5. Nodes ----------
  const nodes: LayoutNode[] = [];
  if (state.layers.nodes) {
    const nodeOpacity = Math.min(0.68, 0.28 + intensity * 0.16);
    for (let i = 0; i < xStops.length; i++) {
      for (let j = 0; j < yStops.length; j++) {
        const isCorner = (i === 0 || i === xStops.length - 1) && (j === 0 || j === yStops.length - 1);
        if (isCorner || rng.chance(0.22 + intensity * 0.15)) {
          nodes.push({
            id: `node-${i}-${j}`,
            x: xStops[i],
            y: yStops[j],
            kind: isCorner ? 'cross' : rng.pick(['dot', 'cross', 'ring', 'tick-h']),
            size: isCorner ? 7 : rng.range(3.5, 6),
            opacity: nodeOpacity,
          });
        }
      }
    }
  }

  // ---------- 6. Grid Pattern Patches ----------
  const gridPatches: LayoutGridPatch[] = [];
  if (state.layers.grid) {
    const patchCount = exp ? 2 : 1;
    for (let p = 0; p < patchCount; p++) {
      const ci1 = rng.int(0, Math.max(0, xStops.length - 3));
      const ci2 = Math.min(xStops.length - 1, ci1 + rng.int(1, xStops.length - 1 - ci1));
      const ri1 = rng.int(0, Math.max(0, yStops.length - 2));
      const ri2 = Math.min(yStops.length - 1, ri1 + rng.int(1, yStops.length - 1 - ri1));

      const kind: LayoutGridPatch['kind'] =
        state.gridMode === 'math-curve'
          ? 'dots'
          : state.gridMode === 'non-orthogonal' || exp
          ? rng.pick(['crosshatch', 'dots'] as const)
          : rng.pick(['dots', 'lines', 'crosshatch'] as const);

      gridPatches.push({
        id: `grid-patch-${p}`,
        rect: {
          x: xStops[ci1],
          y: yStops[ri1],
          w: Math.max(innerW * 0.25, xStops[ci2] - xStops[ci1]),
          h: Math.max(innerH * 0.22, yStops[ri2] - yStops[ri1]),
        },
        kind,
        spacing: kind === 'dots' ? 12 : 14,
        opacity: kind === 'crosshatch' ? 0.28 : 0.34,
      });
    }
  }

  // ---------- 7. Watermark Graphics ----------
  let watermark: LayoutWatermark | null = null;
  if (state.layers.graphics) {
    const glyphs =
      state.presetLang === 'zh'
        ? ['格', '序', '留', '白', 'A', 'W', 'love', '&']
        : ['A', 'W', 'K', 'G', 'M', 'love', '&', '01'];
    const text = rng.pick(glyphs);
    const isScript = text === 'love' || text === '&';
    watermark = {
      text,
      x: width * rng.range(0.18, 0.72),
      y: height * rng.range(0.28, 0.78),
      fontSize: Math.min(width, height) * rng.range(0.55, exp ? 0.92 : 0.78),
      rotation: exp && rng.chance(0.5) ? rng.range(-14, 14) : 0,
      italic: isScript || rng.chance(0.35),
      script: isScript,
      opacity: palette.isDark ? rng.range(0.055, 0.11) : rng.range(0.045, 0.09),
      fontFamily: isScript
        ? '"Alex Brush", "Cormorant Garamond", cursive'
        : state.fontRoles.display.fontFamily,
    };
  }

  // ---------- 8. Title Groups (with Vertical CJK + Photo Saliency Guard) ----------
  const pool = getPoolForState(state);
  const largePool = copyRng.shuffle(pool.large);
  const smallPool = copyRng.shuffle(pool.small);

  const titleBlocks: LayoutTitleBlock[] = [];
  const totalLarge = Math.max(1, Math.min(3, state.largeGroupCount));
  const totalSmall = Math.max(0, Math.min(4, state.smallGroupCount));

  const hasRightSideBand =
    state.layers.zones &&
    state.layers.image &&
    !state.randomSlice &&
    !imageFramedInset &&
    imageFrame?.w === width &&
    zones[0] &&
    zones[0].rect.x > 0;
  const hasLeftSideBand =
    state.layers.zones &&
    state.layers.image &&
    !state.randomSlice &&
    !imageFramedInset &&
    imageFrame?.w === width &&
    zones[0] &&
    zones[0].rect.x === 0;

  const resolveAlign = (fallback: 'left' | 'center' | 'right'): 'left' | 'center' | 'right' => {
    if (state.alignMode === 'center') return 'center';
    if (state.alignMode === 'random') return rng.pick(['left', 'center', 'right']);
    return fallback;
  };

  interface AnchorSlot {
    x: number;
    y: number;
    w: number;
    align: 'left' | 'center' | 'right';
  }

  const buildSlots = (): AnchorSlot[] => {
    if (isVerticalMode) {
      // Native Vertical CJK Exhibition Poster Columns (right-to-left architectural balance)
      return [
        { x: innerX + innerW * 0.66, y: innerY + innerH * 0.08, w: innerW * 0.28, align: 'left' },
        { x: innerX + innerW * 0.1, y: innerY + innerH * 0.12, w: innerW * 0.26, align: 'left' },
        { x: innerX + innerW * 0.4, y: innerY + innerH * 0.14, w: innerW * 0.24, align: 'left' },
        { x: innerX + innerW * 0.12, y: innerY + innerH * 0.56, w: innerW * 0.26, align: 'left' },
        { x: innerX + innerW * 0.68, y: innerY + innerH * 0.56, w: innerW * 0.26, align: 'left' },
      ];
    }

    if (hasRightSideBand && zones[0]) {
      const z = zones[0].rect;
      return [
        { x: z.x + z.w * 0.1, y: innerY + innerH * 0.08, w: z.w * 0.8, align: 'right' },
        { x: z.x + z.w * 0.1, y: innerY + innerH * 0.56, w: z.w * 0.8, align: 'right' },
        { x: z.x + z.w * 0.1, y: innerY + innerH * 0.76, w: z.w * 0.8, align: 'right' },
        { x: innerX, y: innerY + innerH * 0.08, w: innerW * 0.45, align: 'left' },
        { x: innerX, y: innerY + innerH * 0.78, w: innerW * 0.45, align: 'left' },
      ];
    }
    if (hasLeftSideBand && zones[0]) {
      const z = zones[0].rect;
      return [
        { x: z.x + z.w * 0.1, y: innerY + innerH * 0.1, w: z.w * 0.8, align: 'left' },
        { x: z.x + z.w * 0.1, y: innerY + innerH * 0.58, w: z.w * 0.8, align: 'left' },
        { x: z.x + z.w * 0.1, y: innerY + innerH * 0.78, w: z.w * 0.8, align: 'left' },
        { x: z.w + innerX * 0.6, y: innerY + innerH * 0.12, w: innerW * 0.42, align: 'right' },
        { x: z.w + innerX * 0.6, y: innerY + innerH * 0.78, w: innerW * 0.42, align: 'right' },
      ];
    }

    if (state.randomSlice && imageSlices.length > 0) {
      return [
        { x: innerX + innerW * 0.12, y: height * 0.76, w: innerW * 0.76, align: 'center' },
        { x: innerX, y: innerY * 1.95, w: innerW * 0.48, align: 'left' },
        { x: innerX + innerW * 0.52, y: height * 0.87, w: innerW * 0.44, align: 'right' },
        { x: innerX, y: height * 0.46, w: innerW * 0.44, align: 'left' },
        { x: innerX + innerW * 0.54, y: innerY * 1.95, w: innerW * 0.44, align: 'right' },
      ];
    }

    const templateIdx = rng.int(0, 4);
    if (isWide) {
      if (templateIdx % 2 === 0) {
        return [
          { x: innerX + innerW * 0.02, y: innerY + innerH * 0.08, w: innerW * 0.56, align: 'left' },
          { x: innerX + innerW * 0.02, y: innerY + innerH * 0.58, w: innerW * 0.28, align: 'left' },
          { x: innerX + innerW * 0.34, y: innerY + innerH * 0.62, w: innerW * 0.28, align: 'left' },
          { x: innerX + innerW * 0.68, y: innerY + innerH * 0.18, w: innerW * 0.28, align: 'right' },
          { x: innerX + innerW * 0.68, y: innerY + innerH * 0.66, w: innerW * 0.28, align: 'right' },
        ];
      }
      return [
        { x: innerX + innerW * 0.22, y: innerY + innerH * 0.2, w: innerW * 0.56, align: 'center' },
        { x: innerX + innerW * 0.32, y: innerY + innerH * 0.7, w: innerW * 0.36, align: 'center' },
        { x: innerX + innerW * 0.04, y: innerY + innerH * 0.14, w: innerW * 0.26, align: 'left' },
        { x: innerX + innerW * 0.72, y: innerY + innerH * 0.68, w: innerW * 0.24, align: 'right' },
        { x: innerX + innerW * 0.04, y: innerY + innerH * 0.72, w: innerW * 0.24, align: 'left' },
      ];
    }

    switch (templateIdx) {
      case 0:
        return [
          { x: innerX + innerW * 0.1, y: innerY + innerH * 0.14, w: innerW * 0.8, align: 'center' },
          { x: innerX + innerW * 0.18, y: innerY + innerH * 0.52, w: innerW * 0.64, align: 'center' },
          { x: innerX + innerW * 0.22, y: innerY + innerH * 0.74, w: innerW * 0.56, align: 'center' },
          { x: innerX + innerW * 0.05, y: innerY + innerH * 0.84, w: innerW * 0.42, align: 'left' },
          { x: innerX + innerW * 0.54, y: innerY + innerH * 0.84, w: innerW * 0.42, align: 'right' },
        ];
      case 1:
        return [
          { x: innerX + innerW * 0.04, y: innerY + innerH * 0.12, w: innerW * 0.72, align: 'left' },
          { x: innerX + innerW * 0.04, y: innerY + innerH * 0.52, w: innerW * 0.55, align: 'left' },
          { x: innerX + innerW * 0.04, y: innerY + innerH * 0.66, w: innerW * 0.58, align: 'left' },
          { x: innerX + innerW * 0.54, y: innerY + innerH * 0.78, w: innerW * 0.42, align: 'right' },
          { x: innerX + innerW * 0.54, y: innerY + innerH * 0.12, w: innerW * 0.42, align: 'right' },
        ];
      case 2:
        return [
          { x: innerX + innerW * 0.24, y: innerY + innerH * 0.46, w: innerW * 0.68, align: 'right' },
          { x: innerX + innerW * 0.46, y: innerY + innerH * 0.74, w: innerW * 0.46, align: 'right' },
          { x: innerX + innerW * 0.06, y: innerY + innerH * 0.12, w: innerW * 0.48, align: 'left' },
          { x: innerX + innerW * 0.06, y: innerY + innerH * 0.74, w: innerW * 0.36, align: 'left' },
          { x: innerX + innerW * 0.3, y: innerY + innerH * 0.26, w: innerW * 0.44, align: 'center' },
        ];
      case 3:
        return [
          { x: innerX + innerW * 0.36, y: innerY + innerH * 0.16, w: innerW * 0.6, align: 'left' },
          { x: innerX + innerW * 0.36, y: innerY + innerH * 0.48, w: innerW * 0.58, align: 'left' },
          { x: innerX + innerW * 0.36, y: innerY + innerH * 0.64, w: innerW * 0.56, align: 'left' },
          { x: innerX + innerW * 0.04, y: innerY + innerH * 0.16, w: innerW * 0.3, align: 'left' },
          { x: innerX + innerW * 0.04, y: innerY + innerH * 0.76, w: innerW * 0.3, align: 'left' },
        ];
      default:
        return [
          { x: innerX + innerW * 0.18, y: innerY + innerH * 0.3, w: innerW * 0.64, align: 'left' },
          { x: innerX + innerW * 0.18, y: innerY + innerH * 0.66, w: innerW * 0.48, align: 'left' },
          { x: innerX + innerW * 0.52, y: innerY + innerH * 0.12, w: innerW * 0.42, align: 'right' },
          { x: innerX + innerW * 0.52, y: innerY + innerH * 0.78, w: innerW * 0.42, align: 'right' },
          { x: innerX + innerW * 0.18, y: innerY + innerH * 0.82, w: innerW * 0.4, align: 'left' },
        ];
    }
  };

  let slots = buildSlots();

  // Smart Photo Saliency Guard: reorder candidate slots by quietest photographic zone when text sits over photo
  let photoGuardActive = false;
  const exposedPhoto =
    state.smartPhotoGuard &&
    state.layers.image &&
    saliencyMap &&
    !imageFramedInset &&
    !hasLeftSideBand &&
    !hasRightSideBand &&
    !isVerticalMode;

  if (exposedPhoto && saliencyMap) {
    photoGuardActive = true;
    const heroEligible = slots.filter(
      (s) => s.y <= innerY + innerH * 0.54 && s.w >= innerW * 0.48
    );
    const secondarySlots = slots.filter((s) => !heroEligible.includes(s));
    heroEligible.sort((a, b) => {
      const sa = sampleRegionSaliency(saliencyMap, a.x / width, a.y / height, a.w / width, 0.24);
      const sb = sampleRegionSaliency(saliencyMap, b.x / width, b.y / height, b.w / width, 0.24);
      return sa.busyness - sb.busyness;
    });
    slots = [...heroEligible, ...secondarySlots];
  }

  const groupGapShift = (state.rhythm.titleGroupSpacing - 24) * 1.4;
  const overflowNotice =
    !state.lockTitleSize &&
    state.titleOverallSize * state.fontRoles.display.sizeScale > 1.72;
  const effectiveScaleClamp = overflowNotice ? 0.84 : 1.0;

  let slotCursor = 0;
  const minDim = Math.min(width, height);
  const placedBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];

  const estimateBlockHeight = (
    headline: string,
    isLarge: boolean,
    fontScale: number
  ): number => {
    if (isVerticalMode) return Math.min(innerH * 0.62, 340);
    const linesCount = Math.max(1, headline.split('\n').length);
    const px =
      minDim *
      (isLarge ? 0.088 : 0.044) *
      (isLarge ? state.titleOverallSize : state.smallTextSize) *
      fontScale *
      state.fontRoles.display.sizeScale;
    return linesCount * px * state.fontRoles.display.lineHeight + (isLarge ? 78 : 54);
  };

  const resolveNonOverlappingY = (
    x: number,
    y: number,
    w: number,
    estH: number
  ): number => {
    let curY = y;
    for (let pass = 0; pass < 3; pass++) {
      let bumped = false;
      for (const box of placedBoxes) {
        const horizOverlap = x < box.x + box.w - 16 && x + w > box.x + 16;
        const vertOverlap = curY < box.y + box.h + 14 && curY + estH > box.y - 10;
        if (horizOverlap && vertOverlap) {
          curY = box.y + box.h + 22;
          bumped = true;
        }
      }
      if (!bumped) break;
    }
    return Math.min(height - marginY - Math.min(estH, 110), Math.max(marginY, curY));
  };

  const computeReadabilityGuard = (x: number, y: number, w: number, h: number) => {
    if (!exposedPhoto || !saliencyMap) return {};
    // Check if block overlaps imageFrame or slices
    const overlapsImg =
      (imageFrame &&
        x < imageFrame.x + imageFrame.w &&
        x + w > imageFrame.x &&
        y < imageFrame.y + imageFrame.h &&
        y + h > imageFrame.y) ||
      imageSlices.some(
        (s) =>
          x < s.destRect.x + s.destRect.w &&
          x + w > s.destRect.x &&
          y < s.destRect.y + s.destRect.h &&
          y + h > s.destRect.y
      );
    if (!overlapsImg) return {};

    const sample = sampleRegionSaliency(saliencyMap, x / width, y / height, w / width, h / height);
    const darkUnderlying = sample.luminance < 0.46;
    if (sample.busyness > 0.24) {
      return {
        scrimColor: darkUnderlying ? '#0B0D10' : '#F4F3EE',
        scrimOpacity: Math.min(0.68, 0.28 + sample.busyness * 0.52),
        inkOverride: darkUnderlying ? '#F4F2EC' : '#15171A',
      };
    }
    return {
      inkOverride: darkUnderlying ? '#F4F2EC' : '#15171A',
    };
  };

  for (let i = 0; i < totalLarge; i++) {
    const slot = slots[slotCursor % slots.length];
    slotCursor++;
    const item = largePool[i % largePool.length];
    const extraOffsetY = i > 0 ? groupGapShift * i : 0;
    const fScale = (i === 0 ? 1.0 : 0.72) * effectiveScaleClamp;
    const blockW = isVerticalMode ? slot.w : slot.w * state.fontRoles.display.wrapWidth;
    const estH = estimateBlockHeight(item.headline, true, fScale);
    const safeY = resolveNonOverlappingY(slot.x, slot.y + extraOffsetY, blockW, estH);
    const guard = computeReadabilityGuard(slot.x, safeY, blockW, estH);

    placedBoxes.push({ x: slot.x, y: safeY, w: blockW, h: estH });
    titleBlocks.push({
      id: `title-large-${i}`,
      kind: 'large',
      x: slot.x,
      y: safeY,
      maxWidth: blockW,
      align: isVerticalMode ? 'left' : resolveAlign(slot.align),
      eyebrow: item.eyebrow,
      headline: item.headline,
      support: item.support,
      showDash: state.layers.dash && (i === 0 || rng.chance(0.55)),
      dashPosition: rng.pick(['top', 'middle', 'bottom']),
      fontScale: fScale,
      vertical: isVerticalMode,
      ...guard,
    });
  }

  for (let i = 0; i < totalSmall; i++) {
    const slot = slots[slotCursor % slots.length];
    slotCursor++;
    const item = smallPool[i % smallPool.length];
    const extraOffsetY = groupGapShift * (i + 1) * 0.65;
    const fScale = (state.smallGroupRelativeSize / 100) * effectiveScaleClamp;
    const blockW = isVerticalMode ? slot.w : slot.w * state.fontRoles.support.wrapWidth;
    const estH = estimateBlockHeight(item.headline, false, fScale);
    const safeY = resolveNonOverlappingY(slot.x, slot.y + extraOffsetY, blockW, estH);
    const guard = computeReadabilityGuard(slot.x, safeY, blockW, estH);

    placedBoxes.push({ x: slot.x, y: safeY, w: blockW, h: estH });
    titleBlocks.push({
      id: `title-small-${i}`,
      kind: 'small',
      x: slot.x,
      y: safeY,
      maxWidth: blockW,
      align: isVerticalMode ? 'left' : resolveAlign(slot.align),
      eyebrow: item.eyebrow,
      headline: item.headline,
      support: item.support,
      showDash: state.layers.dash && rng.chance(0.45),
      dashPosition: rng.pick(['top', 'bottom']),
      fontScale: fScale,
      vertical: isVerticalMode,
      ...guard,
    });
  }

  // ---------- 9. Poetry / Micro-Copy ----------
  const poetryBlocks: LayoutPoetryBlock[] = [];
  const poetryPool = copyRng.shuffle(pool.poetry);
  if (state.layers.small && state.poetryCount > 0 && poetryPool.length > 0) {
    const poetrySlots: Array<{ x: number; y: number; align: 'left' | 'center' | 'right' }> = isWide
      ? [
          { x: innerX + innerW * 0.36, y: innerY + innerH * 0.06, align: 'center' },
          { x: innerX + innerW * 0.02, y: innerY + innerH * 0.8, align: 'left' },
          { x: innerX + innerW * 0.74, y: innerY + innerH * 0.08, align: 'right' },
          { x: innerX + innerW * 0.74, y: innerY + innerH * 0.82, align: 'right' },
        ]
      : [
          { x: innerX + innerW * 0.32, y: innerY + innerH * 0.04, align: 'center' },
          { x: innerX + innerW * 0.32, y: innerY + innerH * 0.86, align: 'center' },
          { x: innerX + innerW * 0.04, y: innerY + innerH * 0.42, align: 'left' },
          { x: innerX + innerW * 0.62, y: innerY + innerH * 0.42, align: 'right' },
        ];

    const baseFont = Math.max(
      8,
      Math.round(Math.min(width, height) * 0.0115 * (state.poetrySize / 25) * state.smallTextSize)
    );
    for (let i = 0; i < Math.min(4, state.poetryCount); i++) {
      const pSlot = poetrySlots[i % poetrySlots.length];
      poetryBlocks.push({
        id: `poetry-${i}`,
        x: pSlot.x,
        y: pSlot.y,
        maxWidth: innerW * 0.34,
        align: pSlot.align,
        lines: poetryPool[i % poetryPool.length],
        fontSize: Math.min(18, baseFont),
        opacity: 0.72,
        vertical: isVerticalMode && i === 0,
      });
    }
  }

  // ---------- 10. Editorial Decor Seals & Signatures ----------
  const decors: LayoutDecor[] = [];
  if (state.layers.decor) {
    const decorRng = new SeededRNG(hashMix(state.seed, 909));
    const topMarks: DecorKind[] = ['swiss-square', 'bracket-mark', 'fan', 'serendipity-badge'];
    const bottomMarks: DecorKind[] = ['signature', 'clover', 'seal-zh', 'swiss-square'];

    const topKind = decorRng.pick(topMarks);
    const botKind =
      state.presetLang === 'zh' && (isVerticalMode || decorRng.chance(0.58))
        ? 'seal-zh'
        : decorRng.pick(bottomMarks);

    const topLeft = decorRng.chance(0.5);
    const decorSize = Math.round(Math.min(width, height) * 0.048);

    decors.push({
      id: 'decor-top',
      kind: topKind,
      x: topLeft
        ? innerX
        : topKind === 'serendipity-badge'
        ? innerX + innerW - 122
        : innerX + innerW - decorSize * 1.25,
      y: innerY * 0.62,
      size: decorSize,
      color: state.colorMode === 'experiment' ? palette.accent : palette.ink,
      opacity: 0.85,
      label: topKind === 'serendipity-badge' ? 'AUTOLAYOUT' : undefined,
    });

    decors.push({
      id: 'decor-bottom',
      kind: botKind,
      x: topLeft
        ? botKind === 'signature'
          ? innerX + innerW
          : innerX + innerW - decorSize * 1.15
        : innerX,
      y: height - innerY * 0.95 - decorSize * 0.4,
      size: decorSize,
      color:
        botKind === 'seal-zh' && isVerticalMode
          ? '#B83624'
          : state.colorMode === 'experiment'
          ? palette.accent
          : palette.ink,
      opacity: 0.85,
      label:
        botKind === 'seal-zh'
          ? state.presetLang === 'zh'
            ? '格'
            : '印'
          : botKind === 'signature'
          ? 'AutoLayout Studio'
          : undefined,
    });
  }

  return {
    width,
    height,
    marginX,
    marginY,
    palette,
    zones,
    lines,
    curves,
    nodes,
    gridPatches,
    imageFrame,
    imageFramedInset,
    imageSlices,
    titleBlocks,
    poetryBlocks,
    watermark,
    decors,
    overflowNotice,
    photoGuardActive,
  };
}
