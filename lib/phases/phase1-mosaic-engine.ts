import type { LovePhrase, PortraitAssetConfig } from '../types';

/**
 * PHASE 1 MODULE BOUNDARY — Luminance-Driven Typographic Mosaic Engine
 *
 * Scope reserved for Phase 1:
 * - Load and sample the portrait luminance/alpha buffer offscreen
 * - Pack ~7,000 weighted phrases from LOVE_PHRASES across facial geometry
 * - Render monochrome high-contrast typographic mosaic tiles into a WebGL
 *   instanced buffer or HiDPI Canvas2D atlas
 *
 * Intentionally unimplemented in Phase 0.
 */

export interface MosaicTile {
  id: number;
  phraseId: string;
  /** Normalized stage coordinates in [0, 1]. */
  x: number;
  y: number;
  /** Base font size in world units. */
  scale: number;
  /** Sampled portrait luminance [0..1] controlling ink weight & opacity. */
  luminance: number;
  /** Rotation in radians (subtle contour alignment). */
  rotation: number;
}

export interface LuminanceSampleOptions {
  targetWordCount: number;
  minLuminanceThreshold: number;
  gridColumns: number;
  gridRows: number;
  contrastCurve: number;
}

export interface MosaicBuildResult {
  readonly phase: 'phase-1-mosaic';
  readonly ready: boolean;
  readonly tiles: readonly MosaicTile[];
  readonly totalWords: number;
}

export interface MosaicEngine {
  readonly status: 'stub-phase-0' | 'ready';
  build(
    asset: PortraitAssetConfig,
    phrases: readonly LovePhrase[],
    options: LuminanceSampleOptions
  ): Promise<MosaicBuildResult>;
  dispose(): void;
}

export const DEFAULT_MOSAIC_OPTIONS: LuminanceSampleOptions = {
  targetWordCount: 7000,
  minLuminanceThreshold: 0.06,
  gridColumns: 96,
  gridRows: 128,
  contrastCurve: 1.35,
};

export function createPhase1MosaicEngine(): MosaicEngine {
  return {
    status: 'stub-phase-0',
    async build(_asset, _phrases, options) {
      return {
        phase: 'phase-1-mosaic',
        ready: false,
        tiles: [],
        totalWords: options.targetWordCount,
      };
    },
    dispose() {
      // Phase 1 will release offscreen canvas buffers & GPU instance attributes.
    },
  };
}
