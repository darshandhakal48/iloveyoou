/**
 * Pure cinematic camera choreography engine for Every Word Is You.
 * Choreographs a slow, C²-continuous romantic film sequence visiting ONLY:
 *   1. Her Eyes (`eye`)
 *   2. Her Lips / Smile (`lips`)
 *   3. Her Neck & Collarbone (`neck`)
 * with serene wide-portrait breathers between loops. Hair and hands are omitted.
 */

import type { NormalizedPoint } from '@/lib/types';

export type CinematicStopId = 'portrait' | 'eye' | 'lips' | 'neck';

export interface CinematicStopSpec {
  id: CinematicStopId;
  label: string;
  language: string;
  phrase: string;
  transliteration?: string;
  direction: 'ltr' | 'rtl';
  anchor: NormalizedPoint;
  /** Target zoom multiplier relative to resting full-portrait framing. */
  zoom: number;
  /** Soft feathered bloom radius as a fraction of the portrait's smaller dimension. */
  bloomRadiusFactor: number;
  /** Warm photographic color reveal strength [0..1]. */
  glow: number;
  /** Hold duration in milliseconds at this focal stop. */
  holdMs: number;
  /** Transition flight duration arriving at this stop in milliseconds. */
  transitionMs: number;
  /** Subtle Ken Burns drift vector during hold (normalized portrait units). */
  driftX: number;
  driftY: number;
}

export interface CinematicSample {
  stopId: CinematicStopId;
  /** Normalized portrait anchor currently centered in the camera. */
  anchorX: number;
  anchorY: number;
  /** Camera zoom multiplier relative to full-portrait framing. */
  zoom: number;
  /** Feathered cinematic bloom center (normalized portrait coords). */
  bloomX: number;
  bloomY: number;
  /** Soft bloom intensity [0..1]. */
  bloomStrength: number;
  /** Feathered bloom radius factor relative to portrait draw size. */
  bloomRadiusFactor: number;
  /** Subtle extra vignette depth during close-ups [0..0.18]. */
  vignetteBoost: number;
  /** Active poetic caption shown quietly during close-ups (null during wide portrait). */
  caption: {
    label: string;
    language: string;
    phrase: string;
    transliteration?: string;
    direction: 'ltr' | 'rtl';
    opacity: number;
  } | null;
  /** Normalized loop progress [0..1] for the subtle bottom progress hairline. */
  progress: number;
}

/**
 * Calibrated strictly to the romantic features of
 * /public/assets/aistudio/1000155296_88a45455.png (304×405 RGBA cutout).
 */
export const CINEMATIC_SEQUENCE: readonly CinematicStopSpec[] = [
  {
    id: 'portrait',
    label: 'Portrait',
    language: '',
    phrase: '',
    direction: 'ltr',
    anchor: { x: 0.5, y: 0.44 },
    zoom: 1.0,
    bloomRadiusFactor: 0.45,
    glow: 0,
    transitionMs: 2400,
    holdMs: 1800,
    driftX: 0,
    driftY: 0,
  },
  {
    id: 'eye',
    label: 'EYES',
    language: 'FRENCH',
    phrase: "Je t'aime",
    direction: 'ltr',
    anchor: { x: 0.515, y: 0.295 },
    zoom: 2.85,
    bloomRadiusFactor: 0.34,
    glow: 1.0,
    transitionMs: 2600,
    holdMs: 3600,
    driftX: 0.016,
    driftY: -0.004,
  },
  {
    id: 'lips',
    label: 'LIPS',
    language: 'NEPALI',
    phrase: 'म तिमीलाई माया गर्छु',
    transliteration: 'Ma timilai maya garchhu',
    direction: 'ltr',
    anchor: { x: 0.56, y: 0.415 },
    zoom: 3.1,
    bloomRadiusFactor: 0.31,
    glow: 1.0,
    transitionMs: 2300,
    holdMs: 3600,
    driftX: -0.012,
    driftY: 0.005,
  },
  {
    id: 'neck',
    label: 'NECK',
    language: 'KOREAN',
    phrase: '사랑해',
    transliteration: 'Saranghae',
    direction: 'ltr',
    anchor: { x: 0.468, y: 0.575 },
    zoom: 2.55,
    bloomRadiusFactor: 0.36,
    glow: 1.0,
    transitionMs: 2400,
    holdMs: 3600,
    driftX: 0.009,
    driftY: 0.018,
  },
];

/** C²-continuous quintic smootherstep for silk-smooth cinema acceleration & deceleration. */
export function smootherstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** Total duration of one complete `portrait → eye → lips → neck → (loop)` cycle. */
export const CINEMATIC_CYCLE_MS: number = CINEMATIC_SEQUENCE.reduce(
  (sum, stop, idx) => sum + (idx === 0 ? stop.holdMs : stop.transitionMs + stop.holdMs),
  // Include final graceful pull-back flight from `neck` back into `portrait`.
  CINEMATIC_SEQUENCE[0].transitionMs
);

/**
 * Evaluates the cinematic tour at `elapsedMs` (where 0 begins resting on full portrait,
 * right after the opening color-sweep intro settles). Loops seamlessly forever until stopped.
 */
export function evaluateCinematicTour(elapsedMs: number): CinematicSample {
  const safeMs = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const cycleT = safeMs % CINEMATIC_CYCLE_MS;
  const progress = cycleT / CINEMATIC_CYCLE_MS;

  // Build explicit timeline segments dynamically so editing stop durations stays exact.
  let cursor = 0;

  // Segment 0: Initial serene hold on full portrait.
  const first = CINEMATIC_SEQUENCE[0];
  if (cycleT < first.holdMs) {
    const breath = Math.sin((cycleT / first.holdMs) * Math.PI);
    return {
      stopId: 'portrait',
      anchorX: first.anchor.x,
      anchorY: first.anchor.y,
      zoom: 1 + breath * 0.025,
      bloomX: first.anchor.x,
      bloomY: first.anchor.y,
      bloomStrength: 0,
      bloomRadiusFactor: first.bloomRadiusFactor,
      vignetteBoost: 0,
      caption: null,
      progress,
    };
  }
  cursor += first.holdMs;

  // Visit each romantic stop (`eye`, `lips`, `neck`), then pull back to `portrait`.
  for (let i = 1; i <= CINEMATIC_SEQUENCE.length; i += 1) {
    const prev = CINEMATIC_SEQUENCE[i - 1];
    const isReturn = i === CINEMATIC_SEQUENCE.length;
    const next = isReturn ? CINEMATIC_SEQUENCE[0] : CINEMATIC_SEQUENCE[i];

    // Transition flight into `next`.
    if (cycleT < cursor + next.transitionMs) {
      const localT = (cycleT - cursor) / next.transitionMs;
      const ease = smootherstep(localT);

      // Previous stop's final gently drifted position for zero-jump continuity.
      const startX = prev.anchor.x + prev.driftX * 0.5;
      const startY = prev.anchor.y + prev.driftY * 0.5;
      const endX = next.anchor.x - next.driftX * 0.5;
      const endY = next.anchor.y - next.driftY * 0.5;

      // Subtle cinema dolly arc: relax zoom slightly mid-flight between two close-ups.
      const arcDip =
        prev.id !== 'portrait' && next.id !== 'portrait'
          ? Math.sin(localT * Math.PI) * 0.48
          : 0;
      const zoom = prev.zoom + (next.zoom - prev.zoom) * ease - arcDip;

      // Cross-fade bloom gracefully between stops so light flows like silk.
      const bloomStrength = prev.glow + (next.glow - prev.glow) * ease;
      const fadeOutDip =
        prev.id !== 'portrait' && next.id !== 'portrait'
          ? 1 - Math.sin(localT * Math.PI) * 0.35
          : 1;

      return {
        stopId: ease > 0.5 ? next.id : prev.id,
        anchorX: startX + (endX - startX) * ease,
        anchorY: startY + (endY - startY) * ease,
        zoom: Math.max(1, zoom),
        bloomX: startX + (endX - startX) * ease,
        bloomY: startY + (endY - startY) * ease,
        bloomStrength: bloomStrength * fadeOutDip,
        bloomRadiusFactor:
          prev.bloomRadiusFactor +
          (next.bloomRadiusFactor - prev.bloomRadiusFactor) * ease,
        vignetteBoost: bloomStrength * 0.16,
        caption: null,
        progress,
      };
    }
    cursor += next.transitionMs;

    if (isReturn) break;

    // Gentle Ken Burns hold on the romantic focal stop (`eye`, `lips`, or `neck`).
    if (cycleT < cursor + next.holdMs) {
      const localT = (cycleT - cursor) / next.holdMs;
      // Smooth sine-in / sine-out caption envelope so words whisper in & melt away.
      const captionFadeIn = smootherstep(Math.min(1, localT / 0.2));
      const captionFadeOut = smootherstep(Math.min(1, (1 - localT) / 0.22));
      const captionOpacity = Math.min(captionFadeIn, captionFadeOut);

      // Gentle breathing drift centered around the anchor.
      const driftProgress = (localT - 0.5);
      const ax = next.anchor.x + next.driftX * driftProgress;
      const ay = next.anchor.y + next.driftY * driftProgress;
      const zoomBreath = Math.sin(localT * Math.PI) * 0.08;
      const glowBreath = 0.92 + Math.sin(localT * Math.PI) * 0.08;

      return {
        stopId: next.id,
        anchorX: ax,
        anchorY: ay,
        zoom: next.zoom + zoomBreath,
        bloomX: ax,
        bloomY: ay,
        bloomStrength: next.glow * glowBreath,
        bloomRadiusFactor: next.bloomRadiusFactor,
        vignetteBoost: 0.16,
        caption: {
          label: next.label,
          language: next.language,
          phrase: next.phrase,
          transliteration: next.transliteration,
          direction: next.direction,
          opacity: captionOpacity,
        },
        progress,
      };
    }
    cursor += next.holdMs;
  }

  return {
    stopId: 'portrait',
    anchorX: first.anchor.x,
    anchorY: first.anchor.y,
    zoom: 1,
    bloomX: first.anchor.x,
    bloomY: first.anchor.y,
    bloomStrength: 0,
    bloomRadiusFactor: first.bloomRadiusFactor,
    vignetteBoost: 0,
    caption: null,
    progress: 0,
  };
}
