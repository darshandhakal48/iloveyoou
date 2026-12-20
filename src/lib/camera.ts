/**
 * Pure camera & opening-intro math for Every Word Is You.
 * Handles cursor-anchored wheel zoom, two-finger pinch-to-zoom, bounded panning,
 * zoom-driven word color tinting (> 2.2×), and the single opening animation.
 */

export interface CameraState {
  /** Zoom scale relative to resting full-portrait framing (0.8× .. 8.5×). */
  zoom: number;
  /** Pan offset in CSS pixels from the viewport center (applied in screen space). */
  panX: number;
  /** Pan offset in CSS pixels from the viewport center (applied in screen space). */
  panY: number;
}

export interface OpeningIntroState {
  /** Current intro zoom multiplier (>= 1.0, easing down to 1.0). */
  zoom: number;
  /** Warm photo color blend during intro [1.0 → 0.0 monochrome resting]. */
  colorMix: number;
  /** Radial phrase sweep dispersion [1.0 → 0.0 locked portrait]. */
  scatter: number;
  /** Overall opacity lift [0.35 → 1.0]. */
  alpha: number;
  /** True once the opening animation has completely settled at rest. */
  done: boolean;
}

export const MIN_ZOOM = 0.8;
export const MAX_ZOOM = 8.5;
export const INTRO_DURATION_MS = 2900;

export const RESTING_CAMERA: CameraState = {
  zoom: 1,
  panX: 0,
  panY: 0,
};

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeOutQuart(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 4);
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Clamps pan offsets cleanly so the portrait never drifts completely off-screen.
 */
export function clampPan(
  panX: number,
  panY: number,
  zoom: number,
  viewW: number,
  viewH: number
): { panX: number; panY: number } {
  const maxPanX = Math.max(viewW * 0.18, viewW * (zoom - 0.5) * 0.52);
  const maxPanY = Math.max(viewH * 0.18, viewH * (zoom - 0.5) * 0.52);
  return {
    panX: clamp(panX, -maxPanX, maxPanX),
    panY: clamp(panY, -maxPanY, maxPanY),
  };
}

/**
 * Zooms the camera while keeping the exact world point under `(focalX, focalY)`
 * pinned in place under the user's cursor or two-finger pinch midpoint.
 */
export function zoomAtPoint(
  current: CameraState,
  requestedZoom: number,
  focalX: number,
  focalY: number,
  viewW: number,
  viewH: number
): CameraState {
  const nextZoom = clamp(requestedZoom, MIN_ZOOM, MAX_ZOOM);
  const cx = viewW * 0.5;
  const cy = viewH * 0.5;

  // World offset from screen center before zoom.
  const worldX = (focalX - cx - current.panX) / current.zoom;
  const worldY = (focalY - cy - current.panY) / current.zoom;

  const rawPanX = focalX - cx - worldX * nextZoom;
  const rawPanY = focalY - cy - worldY * nextZoom;
  const clamped = clampPan(rawPanX, rawPanY, nextZoom, viewW, viewH);

  return {
    zoom: nextZoom,
    panX: clamped.panX,
    panY: clamped.panY,
  };
}

/**
 * Pans the camera cleanly by `(dx, dy)` screen pixels with generous bounds.
 */
export function panCamera(
  current: CameraState,
  dx: number,
  dy: number,
  viewW: number,
  viewH: number
): CameraState {
  const clamped = clampPan(
    current.panX + dx,
    current.panY + dy,
    current.zoom,
    viewW,
    viewH
  );
  return {
    zoom: current.zoom,
    panX: clamped.panX,
    panY: clamped.panY,
  };
}

/**
 * Computes a camera state that centers a normalized portrait anchor `(ax, ay)`
 * inside the fitted portrait rect at `targetZoom`.
 */
export function focusCameraOnPortraitPoint(
  portraitRect: { x: number; y: number; w: number; h: number },
  anchor: { x: number; y: number },
  targetZoom: number,
  viewW: number,
  viewH: number
): CameraState {
  const zoom = clamp(targetZoom, MIN_ZOOM, MAX_ZOOM);
  const cx = viewW * 0.5;
  const cy = viewH * 0.5;
  const worldX = portraitRect.x + portraitRect.w * anchor.x - cx;
  const worldY = portraitRect.y + portraitRect.h * anchor.y - cy;
  const clamped = clampPan(-worldX * zoom, -worldY * zoom, zoom, viewW, viewH);
  return {
    zoom,
    panX: clamped.panX,
    panY: clamped.panY,
  };
}

/**
 * Above 2.2× zoom, smoothly sharpens & tints the "I love you" phrases with
 * original color sampled from her photograph underneath.
 */
export function computeZoomColorMix(zoom: number): number {
  return smoothstep(2.2, 4.4, zoom);
}

/**
 * Evaluates the SINGLE opening intro animation (colorful sweeping phrases settling
 * cleanly into the resting monochrome portrait mosaic). Stops permanently once `done: true`.
 */
export function evaluateOpeningIntro(
  elapsedMs: number,
  durationMs: number = INTRO_DURATION_MS,
  reducedMotion: boolean = false
): OpeningIntroState {
  if (reducedMotion || elapsedMs >= durationMs) {
    return {
      zoom: 1,
      colorMix: 0,
      scatter: 0,
      alpha: 1,
      done: true,
    };
  }

  const rawT = clamp(elapsedMs / Math.max(1, durationMs), 0, 1);
  const zoomEase = 1 - Math.pow(1 - rawT, 2.5);
  const colorEase = smoothstep(0.42, 0.96, rawT);
  const scatterEase = 1 - Math.pow(1 - Math.min(1, rawT * 1.12), 2.4);

  return {
    zoom: 1 + (1 - zoomEase) * 2.55,
    colorMix: 1 - colorEase,
    scatter: 1 - scatterEase,
    alpha: 0.58 + 0.42 * easeOutQuart(Math.min(1, rawT * 2.2)),
    done: false,
  };
}

export function computePinchDistance(
  p1: { x: number; y: number },
  p2: { x: number; y: number }
): number {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

export function computePinchMidpoint(
  p1: { x: number; y: number },
  p2: { x: number; y: number }
): { x: number; y: number } {
  return {
    x: (p1.x + p2.x) * 0.5,
    y: (p1.y + p2.y) * 0.5,
  };
}

export function formatZoom(zoom: number): string {
  return `${clamp(zoom, 0.1, 20).toFixed(2)}×`;
}

export function formatCount(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString('en-US');
}
