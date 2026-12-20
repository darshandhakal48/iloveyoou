/**
 * Core domain types for LOVE_LETTER.too.
 * Phase 0 defines the locked schema shared across the HUD shell, code card,
 * multilingual corpus, and future Phase 1–3 rendering engines.
 */

export type RegionId = 'PORTRAIT' | 'EYE' | 'LIPS' | 'RING' | 'HAIR' | 'VERS';

export type ScenePhaseState = 'OUT · gathering' | 'colour · shine' | 'loop';

export type TextDirection = 'ltr' | 'rtl';

export type CodeTokenKind =
  | 'comment'
  | 'keyword'
  | 'ident'
  | 'fn'
  | 'prop'
  | 'string'
  | 'number'
  | 'punct'
  | 'space';

export interface CodeToken {
  kind: CodeTokenKind;
  value: string;
}

export interface LovePhrase {
  /** Stable lowercase slug id (e.g. "en", "ne", "hi"). */
  id: string;
  /** English language name. */
  language: string;
  /** Native language autonym. */
  nativeName: string;
  /** Writing system label (e.g. "Devanagari", "Latin", "Hangul"). */
  script: string;
  /** Authentic localized "I love you" phrase. */
  text: string;
  /** Optional Latin transliteration for non-Latin scripts. */
  transliteration?: string;
  /** Text direction for proper bidi rendering. */
  direction: TextDirection;
  /** Macro geographic/script grouping for diversity sampling. */
  family:
    | 'indic'
    | 'east-asian'
    | 'middle-eastern'
    | 'european'
    | 'southeast-asian'
    | 'african'
    | 'other';
  /** Relative frequency weight for future Phase 1 mosaic packing. */
  weight: number;
}

export interface NormalizedPoint {
  /** Horizontal coordinate in [0, 1] relative to the portrait bounds. */
  x: number;
  /** Vertical coordinate in [0, 1] relative to the portrait bounds. */
  y: number;
}

export interface RegionSpec {
  id: RegionId;
  /** Locked uppercase label shown in the bottom selector strip. */
  label: RegionId;
  /** Concise descriptor for accessibility & subtle preview tooltips. */
  description: string;
  /** Corresponding 0-based line index in love-letter.js. */
  codeLineIndex: number;
  /** Normalized focal point calibrated to 1000155296_88a45455.png. */
  anchor: NormalizedPoint;
  /** Spotlight diameter expressed as fraction of stage width. */
  spotlightRadius: number;
  /** Simulated camera zoom factor for this focus region. */
  zoom: number;
  /** Scene indicator readout shown top-right in the HUD. */
  sceneState: ScenePhaseState;
  /** Footer progress readout percentage in [0, 100]. */
  progressPct: number;
  /** Subtle focal highlight hue (kept restrained). */
  accentHex: string;
  /** Preview saturation in [0, 1] when focused in Phase 0 shell. */
  colorReveal: number;
}

export interface CodeLineSpec {
  /** 0-based index. */
  index: number;
  /** 1-based line number rendered in gutter. */
  lineNumber: number;
  /** Exact raw source string (immutable contract). */
  raw: string;
  /** Syntax tokens for safe React rendering. */
  tokens: readonly CodeToken[];
  /** Region highlighted when scrubbing to this line. */
  regionId: RegionId;
  /** HUD state indicator associated with this line. */
  sceneState: ScenePhaseState;
  /** Footer progress readout percentage [0, 100]. */
  progressPct: number;
  /** Camera zoom factor associated with this line. */
  zoom: number;
}

export interface PortraitAssetConfig {
  /** Tight cutout portrait used in the primary 9:16 stage. */
  primarySrc: string;
  /** Full waist-up transparent cutout reserved for Phase 1–3 wide zoom-out. */
  fullCutoutSrc: string;
  /** Intrinsic width of primarySrc in pixels. */
  width: number;
  /** Intrinsic height of primarySrc in pixels. */
  height: number;
  /** Accessible alternative text. */
  alt: string;
}

export interface ShowcaseState {
  activeRegion: RegionId;
  activeLineIndex: number;
  isPlaying: boolean;
  elapsedMs: number;
  progressPct: number;
  zoom: number;
  wordCount: number;
  targetWordCount: number;
  languageCount: number;
  sceneState: ScenePhaseState;
  featuredPhraseIndex: number;
  /** Character reveal count on the active code line for typing cursor state. */
  typedChars: number;
}
