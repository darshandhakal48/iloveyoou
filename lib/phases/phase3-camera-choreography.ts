import type { NormalizedPoint, RegionId, ScenePhaseState } from '../types';

/**
 * PHASE 3 MODULE BOUNDARY — Seamless Camera Loop Choreography
 *
 * Scope reserved for Phase 3:
 * - Smooth spline camera path starting tightly on a single "I love you" glyph,
 *   zooming out to reveal the full 7,000-word monochrome portrait, visiting
 *   eye -> lips -> ring -> hair with spring damping, and zooming seamlessly
 *   back in to close the loop
 * - Frame-accurate synchronization with `love-letter.js` active line & cursor
 *
 * Intentionally unimplemented in Phase 0.
 */

export interface CameraKeyframe {
  id: string;
  atNormalized: number; // [0..1]
  zoom: number;
  target: NormalizedPoint;
  regionId: RegionId;
  codeLineIndex: number;
  sceneState: ScenePhaseState;
}

export interface CameraChoreographyState {
  progress: number; // [0..1]
  zoom: number;
  target: NormalizedPoint;
  activeKeyframeId: string;
  loopCount: number;
}

export interface CameraDirector {
  readonly status: 'stub-phase-0' | 'ready';
  readonly keyframes: readonly CameraKeyframe[];
  sample(normalizedProgress: number): CameraChoreographyState;
  dispose(): void;
}

export const PHASE3_DEFAULT_KEYFRAMES: readonly CameraKeyframe[] = [
  {
    id: 'macro-start',
    atNormalized: 0.0,
    zoom: 3.1,
    target: { x: 0.5, y: 0.42 },
    regionId: 'PORTRAIT',
    codeLineIndex: 0,
    sceneState: 'OUT · gathering',
  },
  {
    id: 'portrait-reveal',
    atNormalized: 0.42,
    zoom: 1.0,
    target: { x: 0.5, y: 0.39 },
    regionId: 'PORTRAIT',
    codeLineIndex: 3,
    sceneState: 'OUT · gathering',
  },
  {
    id: 'visit-eye',
    atNormalized: 0.58,
    zoom: 2.35,
    target: { x: 0.47, y: 0.295 },
    regionId: 'EYE',
    codeLineIndex: 4,
    sceneState: 'colour · shine',
  },
  {
    id: 'visit-lips',
    atNormalized: 0.68,
    zoom: 2.45,
    target: { x: 0.565, y: 0.415 },
    regionId: 'LIPS',
    codeLineIndex: 4,
    sceneState: 'colour · shine',
  },
  {
    id: 'visit-ring',
    atNormalized: 0.79,
    zoom: 2.2,
    target: { x: 0.825, y: 0.485 },
    regionId: 'RING',
    codeLineIndex: 5,
    sceneState: 'colour · shine',
  },
  {
    id: 'visit-hair',
    atNormalized: 0.86,
    zoom: 2.15,
    target: { x: 0.23, y: 0.22 },
    regionId: 'HAIR',
    codeLineIndex: 5,
    sceneState: 'colour · shine',
  },
  {
    id: 'macro-loop',
    atNormalized: 1.0,
    zoom: 3.1,
    target: { x: 0.5, y: 0.42 },
    regionId: 'VERS',
    codeLineIndex: 6,
    sceneState: 'loop',
  },
];

export function createPhase3CameraDirector(
  keyframes: readonly CameraKeyframe[] = PHASE3_DEFAULT_KEYFRAMES
): CameraDirector {
  return {
    status: 'stub-phase-0',
    keyframes,
    sample(normalizedProgress) {
      const p = Math.max(0, Math.min(1, normalizedProgress));
      const nearest = keyframes.reduce((best, kf) =>
        Math.abs(kf.atNormalized - p) < Math.abs(best.atNormalized - p) ? kf : best
      );
      return {
        progress: p,
        zoom: nearest.zoom,
        target: { ...nearest.target },
        activeKeyframeId: nearest.id,
        loopCount: 0,
      };
    },
    dispose() {
      // Phase 3 will cancel any external GSAP/RAF timeline handles.
    },
  };
}
