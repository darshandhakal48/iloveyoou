import type { NormalizedPoint, RegionId } from '../types';

/**
 * PHASE 2 MODULE BOUNDARY — GLSL Spotlight Color Reveal & Specular Shine
 *
 * Scope reserved for Phase 2:
 * - Three.js shader material / post-process pass revealing true portrait color
 *   inside the roving cursor spotlight while surrounding text stays monochrome
 * - Specular glint sweep (`spot.colour().shine().float()`) and subtle floating
 *   depth displacement near the focused feature (eye, lips, ring, hair)
 *
 * Intentionally unimplemented in Phase 0.
 */

export interface SpotlightShaderUniforms {
  uTime: number;
  uPointer: NormalizedPoint;
  uRadius: number;
  uSoftness: number;
  uColorReveal: number;
  uShineIntensity: number;
  uFloatAmplitude: number;
}

export interface SpotlightFocusTarget {
  regionId: RegionId;
  point: NormalizedPoint;
  radius: number;
  colorReveal: number;
}

export interface SpotlightController {
  readonly status: 'stub-phase-0' | 'ready';
  setTarget(target: SpotlightFocusTarget): void;
  step(deltaMs: number): SpotlightShaderUniforms;
  dispose(): void;
}

export function createPhase2SpotlightController(
  initialPoint: NormalizedPoint = { x: 0.5, y: 0.39 }
): SpotlightController {
  let current: SpotlightShaderUniforms = {
    uTime: 0,
    uPointer: { ...initialPoint },
    uRadius: 0.28,
    uSoftness: 0.14,
    uColorReveal: 0,
    uShineIntensity: 0,
    uFloatAmplitude: 0,
  };

  return {
    status: 'stub-phase-0',
    setTarget(target) {
      current = {
        ...current,
        uPointer: { ...target.point },
        uRadius: target.radius,
        uColorReveal: target.colorReveal,
      };
    },
    step(deltaMs) {
      current = {
        ...current,
        uTime: current.uTime + Math.max(0, deltaMs) / 1000,
      };
      return { ...current, uPointer: { ...current.uPointer } };
    },
    dispose() {
      // Phase 2 will dispose GLSL ShaderMaterial and render targets.
    },
  };
}
