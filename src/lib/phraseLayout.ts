import { CORE_LANGUAGE_COUNT, CORE_LOVE_PHRASES } from '@/lib/data/love-phrases';
import type { TextDirection } from '@/lib/types';

/**
 * Horizontal Multi-Language Phrase Packing & Portrait Sampling Engine.
 *
 * Packs COMPLETE readable "I love you" phrases from the 52-language corpus
 * continuously along horizontal baseline rows. Each phrase (or word inside a
 * long multi-word sentence) samples the exact portrait alpha, 3-point horizontal
 * luminance (left/center/right), and true RGB color behind its position.
 */

export interface PhraseTokenUnit {
  text: string;
  langIndex: number;
  language: string;
  fullPhrase: string;
  transliteration?: string;
  direction: TextDirection;
  isPhraseEnd: boolean;
}

export interface PlacedPhrase {
  /** Readable word or complete short "I love you" phrase. */
  text: string;
  /** Full localized phrase for tooltip/badge reference. */
  fullPhrase: string;
  transliteration?: string;
  language: string;
  direction: TextDirection;
  langIndex: number;
  row: number;
  /** Normalized horizontal center in [0, 1] relative to portrait rect. */
  x: number;
  /** Normalized vertical baseline center in [0, 1] relative to portrait rect. */
  y: number;
  /** Normalized horizontal width in [0, 1] relative to portrait rect. */
  w: number;
  /** Left-edge luminance [0..1] for horizontal gradient sharpness. */
  lumaL: number;
  /** Center luminance [0..1]. */
  luma: number;
  /** Right-edge luminance [0..1]. */
  lumaR: number;
  /** True sampled RGB color behind center [0..255]. */
  r: number;
  g: number;
  b: number;
  /** Subject alpha weight [0..1] including soft edge feathering. */
  alpha: number;
  /** Deterministic intro scatter direction radians. */
  scatterAngle: number;
  /** Deterministic intro scatter distance multiplier [0..1]. */
  scatterDist: number;
}

export interface PhraseMosaicLayout {
  readonly aspectRatio: number;
  readonly rows: number;
  readonly baseFontSizeNorm: number; // fraction of portrait height
  readonly rowHeightNorm: number; // fraction of portrait height
  readonly phrases: readonly PlacedPhrase[];
  readonly activeWordCount: number;
  readonly languageCount: number;
}

export interface PhraseLayoutOptions {
  /** Number of horizontal baseline rows packed across the portrait height. */
  rows?: number;
  /** Base font size relative to row height (tight editorial rhythm). */
  fontScale?: number;
  /** Spacing between separate phrases as multiple of base font size. */
  phraseGapEm?: number;
  /** Spacing between words within the same phrase as multiple of base font size. */
  wordGapEm?: number;
  /** Maximum characters kept intact as a single phrase token before word-splitting. */
  maxWholePhraseChars?: number;
  /** Width of virtual portrait canvas used when measuring text widths. */
  measureWidth?: number;
}

function deterministicHash(seed: number): number {
  let n = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Soft elliptical portrait feathering so edges melt smoothly into #070709
 * while preserving the lavender hair clip and wrist bangle.
 */
export function computeFeatherMask(nx: number, ny: number): number {
  const dx = (nx - 0.5) / 0.58;
  const dy = (ny - 0.5) / 0.62;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const ellipse = dist <= 0.84 ? 1 : dist >= 1.2 ? 0 : 1 - smoothstep(0.84, 1.2, dist);
  const topFade = ny < 0.02 ? smoothstep(0, 0.02, ny) : 1;
  const bottomFade = ny > 0.95 ? 1 - smoothstep(0.95, 1.0, ny) : 1;
  return Math.max(0, Math.min(1, ellipse * topFade * bottomFade));
}

/**
 * Builds an ordered sequence of readable phrases and word tokens prioritizing
 * iconic multilingual declarations ("I love you", "म तिमीलाई माया गर्छु",
 * "मैं तुमसे प्यार करता हूँ", "Je t'aime", "사랑해", "愛してる", "Te amo",
 * "Ich liebe dich", "Ti amo", "Eu te amo", "আমি তোমাকে ভালোবাসি", "أحبك", etc.)
 * mixed seamlessly across all 52 languages.
 */
export function buildOrderedPhraseSequence(
  maxWholePhraseChars: number = 14
): PhraseTokenUnit[] {
  const units: PhraseTokenUnit[] = [];

  CORE_LOVE_PHRASES.forEach((phrase, langIndex) => {
    const clean = phrase.text.replace(/\s+/g, ' ').trim();
    const words = clean.split(' ').filter(Boolean);

    // Keep short phrases intact as one unmistakable phrase unit (e.g. "I love you",
    // "Je t'aime", "사랑해", "愛してる", "Te amo", "Ti amo", "Eu te amo", "أحبك").
    if (clean.length <= maxWholePhraseChars || words.length <= 1) {
      units.push({
        text: clean,
        langIndex,
        language: phrase.language,
        fullPhrase: clean,
        transliteration: phrase.transliteration,
        direction: phrase.direction,
        isPhraseEnd: true,
      });
      return;
    }

    // For longer multi-word sentences, keep every word intact & ordered sequentially
    // along the horizontal baseline so zoomed-in lines read accurately word-by-word
    // while each word samples the exact portrait pixels beneath it.
    words.forEach((word, wIdx) => {
      units.push({
        text: word,
        langIndex,
        language: phrase.language,
        fullPhrase: clean,
        transliteration: phrase.transliteration,
        direction: phrase.direction,
        isPhraseEnd: wIdx === words.length - 1,
      });
    });
  });

  return units;
}

/**
 * Applies facial-feature-friendly monochrome contrast shaping.
 */
function shapeLuma(rawLuma: number): number {
  const gamma = Math.pow(Math.max(0, Math.min(1, rawLuma)), 0.86);
  const sCurve = gamma * gamma * (3 - 2 * gamma);
  return Math.max(0.08, Math.min(1, 0.58 * sCurve + 0.42 * gamma));
}

function samplePixel(
  pixels: Uint8ClampedArray | number[],
  width: number,
  height: number,
  nx: number,
  ny: number
): { r: number; g: number; b: number; a: number; luma: number } {
  const px = Math.max(0, Math.min(width - 1, Math.floor(nx * width)));
  const py = Math.max(0, Math.min(height - 1, Math.floor(ny * height)));
  const idx = (py * width + px) * 4;
  const r = pixels[idx] ?? 0;
  const g = pixels[idx + 1] ?? 0;
  const b = pixels[idx + 2] ?? 0;
  const a = (pixels[idx + 3] ?? 255) / 255;
  const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return { r, g, b, a, luma };
}

/**
 * Samples a horizontal span of the portrait behind a phrase/word to capture
 * exact left/center/right brightness, average RGB color, and silhouette alpha.
 */
function sampleSpan(
  pixels: Uint8ClampedArray | number[],
  width: number,
  height: number,
  nxCenter: number,
  nyCenter: number,
  nw: number
): {
  lumaL: number;
  luma: number;
  lumaR: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
} {
  const left = samplePixel(pixels, width, height, nxCenter - nw * 0.36, nyCenter);
  const mid = samplePixel(pixels, width, height, nxCenter, nyCenter);
  const right = samplePixel(pixels, width, height, nxCenter + nw * 0.36, nyCenter);

  const avgA = (left.a + mid.a * 2 + right.a) / 4;
  const feather = computeFeatherMask(nxCenter, nyCenter);
  const alpha = Math.max(0, Math.min(1, avgA * feather));

  const wSum = Math.max(0.001, left.a + mid.a * 2 + right.a);
  const r = Math.round((left.r * left.a + mid.r * mid.a * 2 + right.r * right.a) / wSum);
  const g = Math.round((left.g * left.a + mid.g * mid.a * 2 + right.g * right.a) / wSum);
  const b = Math.round((left.b * left.a + mid.b * mid.a * 2 + right.b * right.a) / wSum);

  return {
    lumaL: shapeLuma(left.luma),
    luma: shapeLuma(mid.luma),
    lumaR: shapeLuma(right.luma),
    r,
    g,
    b,
    alpha,
  };
}

/**
 * Pure, testable horizontal phrase row layout builder.
 * Accepts a `measureWidth(text, fontSizePx)` callback so it works cleanly in both
 * HTML5 Canvas 2D (exact font metrics!) and Node unit tests (deterministic estimate).
 */
export function layoutPhraseRows(
  pixels: Uint8ClampedArray | number[],
  imgWidth: number,
  imgHeight: number,
  measureWidth: (text: string, fontSizePx: number) => number,
  options: PhraseLayoutOptions = {}
): PhraseMosaicLayout {
  const rows = Math.max(32, Math.min(140, Math.round(options.rows ?? 102)));
  const fontScale = options.fontScale ?? 0.78;
  const phraseGapEm = options.phraseGapEm ?? 0.85;
  const wordGapEm = options.wordGapEm ?? 0.34;
  const maxWholePhraseChars = options.maxWholePhraseChars ?? 14;

  const aspectRatio = imgWidth / Math.max(1, imgHeight);
  const virtualW = options.measureWidth ?? 480;
  const virtualH = virtualW / Math.max(0.25, aspectRatio);
  const rowHeightPx = virtualH / rows;
  const fontSizePx = rowHeightPx * fontScale;
  const phraseGapPx = fontSizePx * phraseGapEm;
  const wordGapPx = fontSizePx * wordGapEm;

  const sequence = buildOrderedPhraseSequence(maxWholePhraseChars);
  const placed: PlacedPhrase[] = [];
  let seqIdx = 0;

  for (let row = 0; row < rows; row += 1) {
    const yPx = (row + 0.5) * rowHeightPx;
    const ny = yPx / virtualH;

    // Subtle row stagger so vertical gaps between phrases never line up in ugly rivers.
    seqIdx = (row * 5) % sequence.length;
    let cursorX = -(deterministicHash(row * 31 + 7) * fontSizePx * 4);

    while (cursorX < virtualW + fontSizePx * 2) {
      const unit = sequence[seqIdx % sequence.length];
      seqIdx += 1;

      const measuredW = Math.max(fontSizePx * 0.7, measureWidth(unit.text, fontSizePx));
      const centerX = cursorX + measuredW * 0.5;
      const nx = centerX / virtualW;
      const nw = measuredW / virtualW;

      if (centerX > -measuredW * 0.4 && centerX < virtualW + measuredW * 0.4) {
        const sample = sampleSpan(pixels, imgWidth, imgHeight, nx, ny, nw);
        if (sample.alpha >= 0.14) {
          const seed = row * 193 + Math.round(cursorX * 13) + unit.langIndex * 17;
          const h1 = deterministicHash(seed);
          const h2 = deterministicHash(seed + 101);
          placed.push({
            text: unit.text,
            fullPhrase: unit.fullPhrase,
            transliteration: unit.transliteration,
            language: unit.language,
            direction: unit.direction,
            langIndex: unit.langIndex,
            row,
            x: nx,
            y: ny,
            w: nw,
            lumaL: sample.lumaL,
            luma: sample.luma,
            lumaR: sample.lumaR,
            r: sample.r,
            g: sample.g,
            b: sample.b,
            alpha: sample.alpha,
            scatterAngle: h1 * Math.PI * 2,
            scatterDist: 0.25 + h2 * 0.95,
          });
        }
      }

      cursorX += measuredW + (unit.isPhraseEnd ? phraseGapPx : wordGapPx);
    }
  }

  return {
    aspectRatio,
    rows,
    baseFontSizeNorm: fontSizePx / virtualH,
    rowHeightNorm: rowHeightPx / virtualH,
    phrases: placed,
    activeWordCount: placed.length,
    languageCount: CORE_LANGUAGE_COUNT,
  };
}
