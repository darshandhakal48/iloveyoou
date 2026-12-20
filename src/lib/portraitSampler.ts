/**
 * Phase 1 — Portrait-to-Typography Sampling Engine
 *
 * Loads the portrait subject (1000155296.jpg / attached RGBA cutout), applies
 * clean portrait cropping and soft radial/edge feathering so any stone wall or
 * window background never distracts from the face, hair, and kurta, computes
 * local unsharp-mask contrast boosting for sharp eyes/smile/embroidery, and
 * caches the sampled cell grid in memory + sessionStorage for instant reloads.
 */

export interface SampledCell {
  /** Normalized horizontal coordinate in [0, 1]. */
  x: number;
  /** Normalized vertical coordinate in [0, 1]. */
  y: number;
  /** Contrast-boosted monochrome luminance in [0, 1]. */
  luma: number;
  /** Sampled true red channel [0..255] for spotlight color reveal. */
  r: number;
  /** Sampled true green channel [0..255] for spotlight color reveal. */
  g: number;
  /** Sampled true blue channel [0..255] for spotlight color reveal. */
  b: number;
  /** Language index into the 52-language corpus [0..51]. */
  langIndex: number;
  /** Deterministic per-cell micro-jitter in [0, 1]. */
  jitter: number;
  /** Column index in the sampled grid. */
  col: number;
  /** Row index in the sampled grid. */
  row: number;
}

export interface SampledPortraitGrid {
  readonly version: number;
  readonly source: string;
  readonly cols: number;
  readonly rows: number;
  readonly aspectRatio: number;
  readonly cells: readonly SampledCell[];
  readonly activeWordCount: number;
  readonly languageCount: number;
}

export interface PortraitSampleOptions {
  /** Target image URL (defaults to attached tight transparent portrait). */
  src?: string;
  /** Horizontal sampling resolution (110–140 recommended). */
  cols?: number;
  /** Desired active cell count target range for clean density scaling. */
  targetActiveCells?: number;
  /** Number of languages to cycle across cells (locked to 52). */
  languageCount?: number;
  /** Strength of local unsharp-mask contrast boost around eyes & smile. */
  sharpenAmount?: number;
  /** Enable/disable feathering mask (always recommended for clean edges). */
  featherEdges?: boolean;
  /** Force bypass of memory/sessionStorage caches. */
  bypassCache?: boolean;
}

export const DEFAULT_PORTRAIT_SRC = '/assets/aistudio/1000155296_88a45455.png';
export const FALLBACK_RAW_PORTRAIT_SRC = '/assets/aistudio/image_a499ec57.png';
export const SAMPLER_CACHE_VERSION = 3;
export const CORE_LANG_COUNT = 52;

const memoryCache = new Map<string, SampledPortraitGrid>();

/**
 * Computes a deterministic pseudo-random value in [0, 1) from integer grid coordinates.
 */
export function deterministicJitter(col: number, row: number): number {
  let n = Math.imul(col, 374761393) + Math.imul(row, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * Selects a balanced aspect-matched column count inside 110–140 based on stage width.
 */
export function getRecommendedGridCols(viewportWidth: number): number {
  if (viewportWidth < 400) return 110;
  if (viewportWidth < 520) return 120;
  return 132;
}

/**
 * Computes a target active cell count scaled smoothly between ~4,200 and ~6,800
 * depending on available viewport width while staying crisp on mobile.
 */
export function getTargetActiveCellCount(viewportWidth: number): number {
  if (viewportWidth < 400) return 4400;
  if (viewportWidth < 520) return 6000;
  return 6800;
}

/**
 * Soft elliptical & bottom-edge feather weight in [0, 1] so background edges
 * (stone wall, window frames, harsh outer corners) fade smoothly to black
 * while preserving the lavender hair clip and wrist bangle.
 */
export function computePortraitFeather(nx: number, ny: number): number {
  const dx = (nx - 0.5) / 0.58;
  const dy = (ny - 0.5) / 0.62;
  const radialDist = Math.sqrt(dx * dx + dy * dy);
  const ellipseFade =
    radialDist <= 0.82
      ? 1
      : radialDist >= 1.2
        ? 0
        : 1 - smoothstep(0.82, 1.2, radialDist);

  const topFade = ny < 0.02 ? smoothstep(0, 0.02, ny) : 1;
  const bottomFade = ny > 0.95 ? 1 - smoothstep(0.95, 1.0, ny) : 1;

  return Math.max(0, Math.min(1, ellipseFade * topFade * bottomFade));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Converts sRGB channels [0..255] to perceptual luminance [0..1].
 */
export function rgbToLuma(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * Applies facial-feature-friendly S-curve contrast shaping so eyes, smile,
 * bindi, and embroidered kurta details stand out cleanly in monochrome ink.
 */
export function shapePortraitLuma(
  luma: number,
  localMean: number,
  sharpenAmount: number
): number {
  // Local unsharp mask accentuates eyebrows, irises, lips, and white embroidery.
  const sharpened = luma + (luma - localMean) * sharpenAmount;
  const clamped = Math.max(0, Math.min(1, sharpened));

  // Mild gamma lift so dark hair retains silhouette separation on #070709,
  // while midtones/highlights stay luminous and photographic.
  const gamma = Math.pow(clamped, 0.88);
  const sCurve = gamma * gamma * (3 - 2 * gamma);
  return Math.max(0, Math.min(1, 0.62 * sCurve + 0.38 * gamma));
}

/**
 * Builds a sampled portrait grid purely from raw RGBA ImageData-compatible bytes.
 * Exposed for deterministic Node unit testing with zero DOM dependency.
 */
export function sampleImageDataToGrid(
  pixels: Uint8ClampedArray | number[],
  width: number,
  height: number,
  options: {
    source?: string;
    cols: number;
    targetActiveCells: number;
    languageCount?: number;
    sharpenAmount?: number;
    featherEdges?: boolean;
  }
): SampledPortraitGrid {
  const source = options.source ?? DEFAULT_PORTRAIT_SRC;
  const cols = Math.max(20, Math.min(160, Math.round(options.cols)));
  const languageCount = Math.max(1, options.languageCount ?? CORE_LANG_COUNT);
  const sharpenAmount = options.sharpenAmount ?? 1.45;
  const featherEdges = options.featherEdges ?? true;

  const aspectRatio = width / Math.max(1, height);
  // Compute rows directly from image aspect ratio for exact aspect-matched grid.
  const rows = Math.max(20, Math.round(cols / aspectRatio));

  const rawLuma = new Float32Array(cols * rows);
  const rawAlpha = new Float32Array(cols * rows);
  const rawR = new Uint8ClampedArray(cols * rows);
  const rawG = new Uint8ClampedArray(cols * rows);
  const rawB = new Uint8ClampedArray(cols * rows);

  // Step 1: Bilinearly / box sample the source RGBA buffer into (cols x rows).
  for (let row = 0; row < rows; row += 1) {
    const ny = (row + 0.5) / rows;
    const py = Math.min(height - 1, Math.floor(ny * height));
    for (let col = 0; col < cols; col += 1) {
      const nx = (col + 0.5) / cols;
      const px = Math.min(width - 1, Math.floor(nx * width));
      const idx = (py * width + px) * 4;
      const r = pixels[idx] ?? 0;
      const g = pixels[idx + 1] ?? 0;
      const b = pixels[idx + 2] ?? 0;
      const a = (pixels[idx + 3] ?? 255) / 255;

      const cellIdx = row * cols + col;
      const feather = featherEdges ? computePortraitFeather(nx, ny) : 1;
      rawR[cellIdx] = r;
      rawG[cellIdx] = g;
      rawB[cellIdx] = b;
      rawAlpha[cellIdx] = a * feather;
      rawLuma[cellIdx] = rgbToLuma(r, g, b);
    }
  }

  // Step 2: 3×3 neighborhood mean luminance for unsharp contrast boost.
  const candidates: SampledCell[] = [];
  for (let row = 0; row < rows; row += 1) {
    const ny = (row + 0.5) / rows;
    for (let col = 0; col < cols; col += 1) {
      const cellIdx = row * cols + col;
      const alpha = rawAlpha[cellIdx];
      if (alpha < 0.14) continue;

      let sum = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const rr = row + dy;
        if (rr < 0 || rr >= rows) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const cc = col + dx;
          if (cc < 0 || cc >= cols) continue;
          const nIdx = rr * cols + cc;
          if (rawAlpha[nIdx] < 0.1) continue;
          sum += rawLuma[nIdx];
          count += 1;
        }
      }

      const localMean = count > 0 ? sum / count : rawLuma[cellIdx];
      const baseLuma = rawLuma[cellIdx];
      const boosted = shapePortraitLuma(baseLuma, localMean, sharpenAmount);
      // Preserve gentle silhouette visibility on dark hair against #070709 while
      // letting eyes, brows, and smile pop sharply.
      const finalLuma = Math.max(0.11, Math.min(1, boosted * Math.min(1, alpha * 1.12)));
      const nx = (col + 0.5) / cols;
      const jitter = deterministicJitter(col, row);
      const langIndex =
        Math.abs(row * 17 + col * 7 + Math.floor(jitter * 13)) % languageCount;

      candidates.push({
        x: nx,
        y: ny,
        luma: finalLuma,
        r: rawR[cellIdx],
        g: rawG[cellIdx],
        b: rawB[cellIdx],
        langIndex,
        jitter,
        col,
        row,
      });
    }
  }

  // Step 3: Uniform aspect-preserving subsampling when candidates exceed targetActiveCells,
  // avoiding random holes across the face, eyes, smile, and kurta silhouette.
  let finalCells: SampledCell[] = candidates;
  const target = Math.max(1000, Math.min(8500, Math.round(options.targetActiveCells)));
  if (candidates.length > target) {
    const keepRatio = target / candidates.length;
    const step = 1 / Math.sqrt(keepRatio);
    const pickedCols = new Set<number>();
    const pickedRows = new Set<number>();
    for (let c = 0; c < cols; c += step) pickedCols.add(Math.floor(c));
    for (let r = 0; r < rows; r += step) pickedRows.add(Math.floor(r));

    const lattice = candidates.filter(
      (cell) => pickedCols.has(cell.col) && pickedRows.has(cell.row)
    );

    if (lattice.length >= target * 0.72 && lattice.length <= target * 1.18) {
      finalCells = lattice;
    } else {
      // Exact deterministic evenly spaced fallback if lattice ratio diverges.
      const stride = candidates.length / target;
      const trimmed: SampledCell[] = [];
      for (let i = 0; i < target; i += 1) {
        const picked = candidates[Math.min(candidates.length - 1, Math.floor(i * stride))];
        if (picked) trimmed.push(picked);
      }
      finalCells = trimmed;
    }
  }

  return {
    version: SAMPLER_CACHE_VERSION,
    source,
    cols,
    rows,
    aspectRatio,
    cells: finalCells,
    activeWordCount: finalCells.length,
    languageCount,
  };
}

function buildCacheKey(src: string, cols: number, targetActiveCells: number): string {
  return `loveletter:mosaic:v${SAMPLER_CACHE_VERSION}:${src}:c${cols}:t${targetActiveCells}`;
}

/**
 * Serializes a sampled grid compactly for sessionStorage caching.
 * Encodes each cell as a tight numeric tuple to stay well under the 5MB quota.
 */
export function serializeSampledGrid(grid: SampledPortraitGrid): string {
  const packed = grid.cells.map((c) => [
    Math.round(c.x * 10000) / 10000,
    Math.round(c.y * 10000) / 10000,
    Math.round(c.luma * 1000) / 1000,
    c.r,
    c.g,
    c.b,
    c.langIndex,
    Math.round(c.jitter * 1000) / 1000,
    c.col,
    c.row,
  ]);
  return JSON.stringify({
    v: grid.version,
    s: grid.source,
    c: grid.cols,
    r: grid.rows,
    a: Math.round(grid.aspectRatio * 10000) / 10000,
    l: grid.languageCount,
    p: packed,
  });
}

export function deserializeSampledGrid(raw: string): SampledPortraitGrid | null {
  try {
    const parsed = JSON.parse(raw) as {
      v?: number;
      s?: string;
      c?: number;
      r?: number;
      a?: number;
      l?: number;
      p?: number[][];
    };
    if (
      parsed.v !== SAMPLER_CACHE_VERSION ||
      typeof parsed.s !== 'string' ||
      typeof parsed.c !== 'number' ||
      typeof parsed.r !== 'number' ||
      typeof parsed.a !== 'number' ||
      !Array.isArray(parsed.p) ||
      parsed.p.length === 0
    ) {
      return null;
    }

    const cells: SampledCell[] = parsed.p.map((row) => ({
      x: row[0] ?? 0,
      y: row[1] ?? 0,
      luma: row[2] ?? 0,
      r: row[3] ?? 0,
      g: row[4] ?? 0,
      b: row[5] ?? 0,
      langIndex: row[6] ?? 0,
      jitter: row[7] ?? 0,
      col: row[8] ?? 0,
      row: row[9] ?? 0,
    }));

    return {
      version: parsed.v,
      source: parsed.s,
      cols: parsed.c,
      rows: parsed.r,
      aspectRatio: parsed.a,
      cells,
      activeWordCount: cells.length,
      languageCount: parsed.l ?? CORE_LANG_COUNT,
    };
  } catch {
    return null;
  }
}

function readFromSessionStorage(key: string): SampledPortraitGrid | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    return deserializeSampledGrid(raw);
  } catch {
    return null;
  }
}

function writeToSessionStorage(key: string, grid: SampledPortraitGrid): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, serializeSampledGrid(grid));
  } catch {
    // Quota exceeded or private browsing — memory cache remains active.
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load portrait image: ${src}`));
    img.src = src;
  });
}

/**
 * Loads the attached portrait image, crops cleanly around the subject when
 * fed a full background photo (like image_a499ec57.png), extracts RGBA pixels
 * on an offscreen canvas, and builds + caches the sampled typographic grid.
 */
export async function loadAndSamplePortrait(
  options: PortraitSampleOptions = {}
): Promise<SampledPortraitGrid> {
  const src = options.src ?? DEFAULT_PORTRAIT_SRC;
  const cols = options.cols ?? 122;
  const targetActiveCells = options.targetActiveCells ?? 5400;
  const languageCount = options.languageCount ?? CORE_LANG_COUNT;
  const cacheKey = buildCacheKey(src, cols, targetActiveCells);

  if (!options.bypassCache) {
    const memHit = memoryCache.get(cacheKey);
    if (memHit) return memHit;

    const sessionHit = readFromSessionStorage(cacheKey);
    if (sessionHit) {
      memoryCache.set(cacheKey, sessionHit);
      return sessionHit;
    }
  }

  let img: HTMLImageElement;
  try {
    img = await loadImageElement(src);
  } catch (err) {
    if (src !== FALLBACK_RAW_PORTRAIT_SRC) {
      img = await loadImageElement(FALLBACK_RAW_PORTRAIT_SRC);
    } else {
      throw err;
    }
  }

  const naturalW = img.naturalWidth || 304;
  const naturalH = img.naturalHeight || 405;

  // Determine clean portrait crop bounds:
  // If given the raw uncropped stone-wall photo, zoom tightly into the subject.
  const isRawScene = src.includes('image_a499ec57');
  const cropX = isRawScene ? Math.round(naturalW * 0.25) : 0;
  const cropY = isRawScene ? Math.round(naturalH * 0.36) : 0;
  const cropW = isRawScene ? Math.round(naturalW * 0.48) : naturalW;
  const cropH = isRawScene ? Math.round(naturalH * 0.56) : naturalH;

  // Sample onto a compact offscreen canvas for crisp, fast pixel reads.
  const offW = Math.min(360, cropW);
  const offH = Math.max(120, Math.round(offW * (cropH / Math.max(1, cropW))));
  const canvas = document.createElement('canvas');
  canvas.width = offW;
  canvas.height = offH;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for portrait sampling.');
  }

  ctx.clearRect(0, 0, offW, offH);
  ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, offW, offH);
  const imageData = ctx.getImageData(0, 0, offW, offH);

  const grid = sampleImageDataToGrid(imageData.data, offW, offH, {
    source: src,
    cols,
    targetActiveCells,
    languageCount,
    sharpenAmount: options.sharpenAmount ?? 1.45,
    featherEdges: options.featherEdges ?? true,
  });

  memoryCache.set(cacheKey, grid);
  writeToSessionStorage(cacheKey, grid);
  return grid;
}

/**
 * Exposes memory cache clearing (useful for tests or manual resets).
 */
export function clearPortraitSamplerCache(): void {
  memoryCache.clear();
  if (typeof window !== 'undefined') {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const key = window.sessionStorage.key(i);
        if (key && key.startsWith('loveletter:mosaic:')) {
          toRemove.push(key);
        }
      }
      toRemove.forEach((k) => window.sessionStorage.removeItem(k));
    } catch {
      // Ignore storage errors.
    }
  }
}
