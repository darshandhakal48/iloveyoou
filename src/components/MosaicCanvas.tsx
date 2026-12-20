'use client';

import { useEffect, useRef, useState } from 'react';
import { CORE_LANGUAGE_COUNT } from '@/lib/data/love-phrases';
import { PORTRAIT_ASSET } from '@/lib/data/regions';
import {
  computePinchDistance,
  computePinchMidpoint,
  computeZoomColorMix,
  easeOutQuart,
  evaluateOpeningIntro,
  focusCameraOnPortraitPoint,
  INTRO_DURATION_MS,
  panCamera,
  RESTING_CAMERA,
  zoomAtPoint,
  type CameraState,
} from '../lib/camera';
import {
  evaluateCinematicTour,
  type CinematicStopId,
} from '../lib/cinematicTour';
import {
  layoutPhraseRows,
  type PhraseMosaicLayout,
  type PlacedPhrase,
} from '../lib/phraseLayout';

export interface MosaicCanvasMetrics {
  activeWordCount: number;
  languageCount: number;
  activeStopId: CinematicStopId | null;
  caption: {
    label: string;
    language: string;
    phrase: string;
    transliteration?: string;
    direction: 'ltr' | 'rtl';
  } | null;
}

export interface MosaicCanvasProps {
  src?: string;
  /** Whether the cinematic romantic tour (eye -> lips -> neck) is currently playing. */
  isAutoPlaying: boolean;
  /** Called immediately when user interaction interrupts & stops the automatic animation. */
  onAutoPlayChange: (playing: boolean) => void;
  /** Increment to trigger the opening color-intro sweep again. */
  replayKey: number;
  /** Increment to smoothly reset the viewing angle back to centered 1.00× portrait. */
  resetViewKey: number;
  /** Called once whenever the user directly interacts with the canvas (scroll/touch/drag/click). */
  onUserInteract?: () => void;
  reducedMotion: boolean;
  onMetricsChange: (metrics: MosaicCanvasMetrics) => void;
  className?: string;
}

function computePortraitRect(
  viewW: number,
  viewH: number,
  aspectRatio: number
): { x: number; y: number; w: number; h: number } {
  const isLandscape = viewW > viewH;
  const padTop = Math.max(isLandscape ? 32 : 76, viewH * (isLandscape ? 0.045 : 0.095));
  const padBottom = Math.max(14, viewH * 0.02);
  const padX = isLandscape ? Math.max(40, viewW * 0.08) : Math.max(10, viewW * 0.025);

  const availW = Math.max(140, viewW - padX * 2);
  const availH = Math.max(180, viewH - padTop - padBottom);

  let w = availW;
  let h = w / Math.max(0.25, aspectRatio);
  if (h > availH) {
    h = availH;
    w = h * aspectRatio;
  }

  return {
    x: (viewW - w) / 2,
    y: padTop + (availH - h) * (isLandscape ? 0.85 : 0.72),
    w,
    h,
  };
}

function resolveCanvasFont(): string {
  if (typeof window === 'undefined') {
    return '"DM Sans", "Noto Sans", sans-serif';
  }
  const style = window.getComputedStyle(document.documentElement);
  const dmSans = style.getPropertyValue('--font-dm-sans').trim();
  const base = dmSans ? `${dmSans}, ` : '';
  return `${base}"DM Sans", "Noto Sans", "Noto Sans Devanagari", "Noto Sans Bengali", "Noto Sans Gujarati", "Noto Sans Telugu", "Noto Sans KR", "Noto Sans JP", "Noto Sans Arabic", system-ui, sans-serif`;
}

/**
 * Full-viewport Canvas 2D multi-language phrase mosaic renderer.
 * - Renders COMPLETE horizontal "I love you" phrases across 52 languages
 * - Opening color sweep -> seamless cinematic tour (eyes -> lips -> neck, NOT hair)
 *   using C² quintic easing, gentle Ken Burns drift, and feathered optical photo bloom
 * - Any user interaction (scroll, touch, drag, pinch, double-click) immediately halts
 *   auto-play right where the user took control, handing over full manual zoom/pan + lens
 */
export default function MosaicCanvas({
  src = PORTRAIT_ASSET.primarySrc,
  isAutoPlaying,
  onAutoPlayChange,
  replayKey,
  resetViewKey,
  onUserInteract,
  reducedMotion,
  onMetricsChange,
  className = '',
}: MosaicCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bloomCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const layoutRef = useRef<PhraseMosaicLayout | null>(null);
  const monoPlateRef = useRef<HTMLCanvasElement | null>(null);
  const colorPlateRef = useRef<HTMLCanvasElement | null>(null);
  const fontRef = useRef<string>('"DM Sans", "Noto Sans", sans-serif');
  const sizeRef = useRef({ width: 960, height: 720, dpr: 1 });

  // Live camera & animation state held in refs for 60fps jitter-free rendering.
  const cameraRef = useRef<CameraState>({ ...RESTING_CAMERA });
  const cameraAnimRef = useRef<{
    from: CameraState;
    to: CameraState;
    startMs: number;
    durationMs: number;
  } | null>(null);

  const introStartRef = useRef<number>(0);
  const introDoneRef = useRef<boolean>(false);

  const autoPlayRef = useRef<boolean>(isAutoPlaying);
  const tourStartRef = useRef<number | null>(null);
  const tourBlendFromRef = useRef<{ cam: CameraState; startMs: number } | null>(null);
  const prevAutoPlayPropRef = useRef<boolean>(isAutoPlaying);

  const lensRef = useRef<{
    active: boolean;
    screenX: number;
    screenY: number;
  }>({
    active: false,
    screenX: 0,
    screenY: 0,
  });

  const hoveredPhraseRef = useRef<MosaicCanvasMetrics['caption']>(null);
  const lastCaptionKeyRef = useRef<string>('');
  const onMetricsRef = useRef(onMetricsChange);
  const onAutoPlayChangeRef = useRef(onAutoPlayChange);
  const onUserInteractRef = useRef(onUserInteract);
  const reducedMotionRef = useRef(reducedMotion);
  const drawRequestRef = useRef<() => void>(() => {});

  useEffect(() => {
    onMetricsRef.current = onMetricsChange;
  }, [onMetricsChange]);

  useEffect(() => {
    onAutoPlayChangeRef.current = onAutoPlayChange;
  }, [onAutoPlayChange]);

  useEffect(() => {
    onUserInteractRef.current = onUserInteract;
  }, [onUserInteract]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  // Synchronize external Play / Stop button toggles with smooth blend-in continuity.
  useEffect(() => {
    const wasPlaying = prevAutoPlayPropRef.current;
    prevAutoPlayPropRef.current = isAutoPlaying;
    autoPlayRef.current = isAutoPlaying;

    if (!ready) return;

    if (isAutoPlaying && !wasPlaying) {
      // Clear manual lens & blend gracefully from wherever the camera sits into the tour.
      lensRef.current = { active: false, screenX: 0, screenY: 0 };
      hoveredPhraseRef.current = null;
      cameraAnimRef.current = null;
      introDoneRef.current = true;
      tourStartRef.current = performance.now();
      tourBlendFromRef.current = {
        cam: { ...cameraRef.current },
        startMs: performance.now(),
      };
      drawRequestRef.current();
    } else if (!isAutoPlaying && wasPlaying) {
      tourBlendFromRef.current = null;
      drawRequestRef.current();
    }
  }, [isAutoPlaying, ready]);

  // Load portrait plates & precompute horizontal multi-language phrase layout once.
  useEffect(() => {
    let cancelled = false;
    fontRef.current = resolveCanvasFont();

    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    img.onload = () => {
      if (cancelled) return;
      const naturalW = img.naturalWidth || 304;
      const naturalH = img.naturalHeight || 405;

      // Offscreen color plate for optical bloom & manual hover lens.
      const colorCanvas = document.createElement('canvas');
      colorCanvas.width = naturalW;
      colorCanvas.height = naturalH;
      const cCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
      if (!cCtx) return;
      cCtx.filter = 'contrast(1.06) brightness(1.04) saturate(1.14)';
      cCtx.drawImage(img, 0, 0, naturalW, naturalH);
      cCtx.filter = 'none';
      colorPlateRef.current = colorCanvas;

      // Offscreen high-contrast monochrome undertone plate.
      const monoCanvas = document.createElement('canvas');
      monoCanvas.width = naturalW;
      monoCanvas.height = naturalH;
      const mCtx = monoCanvas.getContext('2d');
      if (mCtx) {
        mCtx.filter = 'grayscale(1) contrast(1.24) brightness(0.92)';
        mCtx.drawImage(img, 0, 0, naturalW, naturalH);
        mCtx.filter = 'none';
        monoPlateRef.current = monoCanvas;
      }

      // Reusable offscreen buffer for soft feathered cinematic bloom compositing.
      const bloomCanvas = document.createElement('canvas');
      bloomCanvas.width = 480;
      bloomCanvas.height = 480;
      bloomCanvasRef.current = bloomCanvas;

      // Sample unfiltered raw pixels for exact luminance & RGB per phrase.
      const sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = naturalW;
      sampleCanvas.height = naturalH;
      const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
      if (!sCtx) return;
      sCtx.drawImage(img, 0, 0, naturalW, naturalH);
      const imageData = sCtx.getImageData(0, 0, naturalW, naturalH);

      const font = fontRef.current;
      const measureWidth = (text: string, fontSizePx: number) => {
        sCtx.font = `500 ${fontSizePx.toFixed(2)}px ${font}`;
        return sCtx.measureText(text).width;
      };

      const layout = layoutPhraseRows(
        imageData.data,
        naturalW,
        naturalH,
        measureWidth,
        {
          rows: 96,
          fontScale: 0.78,
          phraseGapEm: 0.88,
          wordGapEm: 0.34,
          maxWholePhraseChars: 14,
          measureWidth: 460,
        }
      );

      layoutRef.current = layout;
      const now = performance.now();
      introStartRef.current = now;
      introDoneRef.current = reducedMotionRef.current;
      tourStartRef.current = reducedMotionRef.current ? now : null;
      setLoadError(null);
      setReady(true);

      onMetricsRef.current({
        activeWordCount: layout.activeWordCount,
        languageCount: CORE_LANGUAGE_COUNT,
        activeStopId: 'portrait',
        caption: null,
      });

      drawRequestRef.current();
    };

    img.onerror = () => {
      if (cancelled) return;
      setLoadError('Failed to load portrait image.');
    };

    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [src]);

  // Replay opening color sweep and smoothly restart cinematic tour.
  useEffect(() => {
    if (!ready || replayKey === 0) return;
    cameraRef.current = { ...RESTING_CAMERA };
    cameraAnimRef.current = null;
    tourBlendFromRef.current = null;
    lensRef.current = { active: false, screenX: 0, screenY: 0 };
    hoveredPhraseRef.current = null;
    const now = performance.now();
    introStartRef.current = now;
    introDoneRef.current = reducedMotionRef.current;
    tourStartRef.current = reducedMotionRef.current ? now : null;
    drawRequestRef.current();
  }, [replayKey, ready]);

  // Reset viewing angle smoothly to centered full portrait (1.00×) when PORTRAIT button is clicked.
  useEffect(() => {
    if (!ready || resetViewKey === 0) return;
    lensRef.current = { active: false, screenX: 0, screenY: 0 };
    hoveredPhraseRef.current = null;
    tourBlendFromRef.current = null;
    introDoneRef.current = true;
    if (autoPlayRef.current) {
      autoPlayRef.current = false;
      onAutoPlayChangeRef.current(false);
    }
    cameraAnimRef.current = {
      from: { ...cameraRef.current },
      to: { ...RESTING_CAMERA },
      startMs: performance.now(),
      durationMs: reducedMotionRef.current ? 1 : 560,
    };
    drawRequestRef.current();
  }, [resetViewKey, ready]);

  // Core on-demand render loop + wheel/pinch/drag/hover listeners.
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let rafId = 0;
    let disposed = false;

    const stopAutoPlayImmediately = () => {
      onUserInteractRef.current?.();
      if (autoPlayRef.current) {
        autoPlayRef.current = false;
        tourBlendFromRef.current = null;
        onAutoPlayChangeRef.current(false);
      }
    };

    const emitCaptionIfChanged = (
      stopId: CinematicStopId | null,
      caption: MosaicCanvasMetrics['caption']
    ) => {
      const key = `${stopId ?? ''}|${caption?.label ?? ''}|${caption?.phrase ?? ''}`;
      if (key === lastCaptionKeyRef.current) return;
      lastCaptionKeyRef.current = key;
      const layout = layoutRef.current;
      onMetricsRef.current({
        activeWordCount: layout?.activeWordCount ?? 0,
        languageCount: CORE_LANGUAGE_COUNT,
        activeStopId: stopId,
        caption,
      });
    };

    const updateCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(120, Math.floor(rect.width));
      const height = Math.max(160, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (
        canvas.width !== Math.floor(width * dpr) ||
        canvas.height !== Math.floor(height * dpr)
      ) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }
      sizeRef.current = { width, height, dpr };
    };

    const render = (now: number) => {
      rafId = 0;
      if (disposed) return;

      const { width: viewW, height: viewH, dpr } = sizeRef.current;
      const cx = viewW * 0.5;
      const cy = viewH * 0.5;

      const layout = layoutRef.current;
      if (!layout) return;

      const portraitRect = computePortraitRect(viewW, viewH, layout.aspectRatio);
      let keepAnimating = false;

      // 1. Evaluate opening color-sweep intro.
      const introElapsed = now - introStartRef.current;
      const intro = introDoneRef.current
        ? { zoom: 1, colorMix: 0, scatter: 0, alpha: 1, done: true }
        : evaluateOpeningIntro(
            introElapsed,
            INTRO_DURATION_MS,
            reducedMotionRef.current
          );

      if (!intro.done) {
        keepAnimating = true;
      } else if (!introDoneRef.current) {
        introDoneRef.current = true;
        if (autoPlayRef.current && !reducedMotionRef.current) {
          tourStartRef.current = now;
        }
      }

      // 2. Evaluate active camera state: cinematic tour OR manual/ease-reset camera.
      let activeStopId: CinematicStopId | null = null;
      let activeCaption: MosaicCanvasMetrics['caption'] = hoveredPhraseRef.current;
      let bloomStrength = 0;
      let bloomNormX = 0.5;
      let bloomNormY = 0.44;
      let bloomRadiusFactor = 0.34;
      let vignetteBoost = 0;

      if (intro.done && autoPlayRef.current && !reducedMotionRef.current) {
        if (tourStartRef.current === null) {
          tourStartRef.current = now;
        }
        const tourSample = evaluateCinematicTour(now - tourStartRef.current);
        activeStopId = tourSample.stopId;
        bloomStrength = tourSample.bloomStrength;
        bloomNormX = tourSample.bloomX;
        bloomNormY = tourSample.bloomY;
        bloomRadiusFactor = tourSample.bloomRadiusFactor;
        vignetteBoost = tourSample.vignetteBoost;

        const targetTourCam = focusCameraOnPortraitPoint(
          portraitRect,
          { x: tourSample.anchorX, y: tourSample.anchorY },
          tourSample.zoom,
          viewW,
          viewH
        );

        // Smooth blend-in when user clicks Play from an arbitrary manual zoom/pan.
        const blend = tourBlendFromRef.current;
        if (blend) {
          const bt = Math.min(1, (now - blend.startMs) / 700);
          const be = easeOutQuart(bt);
          cameraRef.current = {
            zoom: blend.cam.zoom + (targetTourCam.zoom - blend.cam.zoom) * be,
            panX: blend.cam.panX + (targetTourCam.panX - blend.cam.panX) * be,
            panY: blend.cam.panY + (targetTourCam.panY - blend.cam.panY) * be,
          };
          bloomStrength *= be;
          if (bt >= 1) tourBlendFromRef.current = null;
        } else {
          cameraRef.current = targetTourCam;
        }

        if (tourSample.caption && tourSample.caption.opacity > 0.12) {
          activeCaption = {
            label: tourSample.caption.label,
            language: tourSample.caption.language,
            phrase: tourSample.caption.phrase,
            transliteration: tourSample.caption.transliteration,
            direction: tourSample.caption.direction,
          };
        } else {
          activeCaption = null;
        }

        keepAnimating = true;
      } else {
        // Manual control mode: evaluate one-shot camera animation (reset/double-tap).
        const camAnim = cameraAnimRef.current;
        if (camAnim) {
          const t = Math.min(
            1,
            Math.max(0, (now - camAnim.startMs) / Math.max(1, camAnim.durationMs))
          );
          const eased = easeOutQuart(t);
          cameraRef.current = {
            zoom: camAnim.from.zoom + (camAnim.to.zoom - camAnim.from.zoom) * eased,
            panX: camAnim.from.panX + (camAnim.to.panX - camAnim.from.panX) * eased,
            panY: camAnim.from.panY + (camAnim.to.panY - camAnim.from.panY) * eased,
          };
          if (t >= 1) {
            cameraAnimRef.current = null;
          } else {
            keepAnimating = true;
          }
        }
      }

      // 3. Clear full viewport background with deep cinema obsidian.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#070709';
      ctx.fillRect(0, 0, viewW, viewH);

      const userCam = cameraRef.current;
      const effZoom = userCam.zoom * intro.zoom;
      const effPanX = userCam.panX;
      const effPanY = userCam.panY;

      // Soft wide gallery halo behind the floating transparent portrait silhouette.
      const haloX = cx + effPanX * 0.45;
      const haloY = cy + effPanY * 0.45 - portraitRect.h * 0.06;
      const haloRadius = Math.max(viewW, viewH) * 0.56;
      const halo = ctx.createRadialGradient(
        haloX,
        haloY,
        portraitRect.w * 0.08,
        haloX,
        haloY,
        haloRadius
      );
      halo.addColorStop(0, 'rgba(44, 48, 60, 0.28)');
      halo.addColorStop(0.45, 'rgba(18, 20, 27, 0.14)');
      halo.addColorStop(1, 'rgba(7, 7, 9, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, viewW, viewH);

      // Compute transformed portrait rectangle on screen.
      const drawX = cx + (portraitRect.x - cx) * effZoom + effPanX;
      const drawY = cy + (portraitRect.y - cy) * effZoom + effPanY;
      const drawW = portraitRect.w * effZoom;
      const drawH = portraitRect.h * effZoom;

      // Zoom-driven color tint curve: rises smoothly above 2.2× zoom.
      const zoomColorMix = computeZoomColorMix(userCam.zoom);
      const globalColorMix = Math.max(intro.colorMix, zoomColorMix * 0.55);

      // Manual hover/touch circular lens (used ONLY when auto-play is paused/stopped).
      const lens = lensRef.current;
      const showManualLens = lens.active && intro.done && !autoPlayRef.current;
      const manualLensRadius = Math.max(
        56,
        Math.min(118, Math.min(viewW, viewH) * 0.16)
      );

      // Layer 1: Subtle monochrome portrait undertone for crisp silhouette depth.
      if (monoPlateRef.current) {
        ctx.save();
        const monoAlpha = intro.done
          ? Math.max(0.09, 0.26 - zoomColorMix * 0.12 - bloomStrength * 0.08)
          : 0.26 * (1 - intro.colorMix * 0.65) * intro.alpha;
        ctx.globalAlpha = monoAlpha;
        ctx.drawImage(monoPlateRef.current, drawX, drawY, drawW, drawH);
        ctx.restore();
      }

      // Layer 2A: Feathered optical soft-focus bloom during cinematic tour (NO harsh rim!).
      const bloomScreenX = drawX + bloomNormX * drawW;
      const bloomScreenY = drawY + bloomNormY * drawH;
      const bloomScreenRadius = Math.min(drawW, drawH) * bloomRadiusFactor;

      if (
        bloomStrength > 0.01 &&
        colorPlateRef.current &&
        bloomCanvasRef.current &&
        bloomScreenRadius > 8
      ) {
        const bCanvas = bloomCanvasRef.current;
        const bSize = bCanvas.width;
        const bCtx = bCanvas.getContext('2d');
        if (bCtx) {
          const left = bloomScreenX - bloomScreenRadius;
          const top = bloomScreenY - bloomScreenRadius;
          const diameter = bloomScreenRadius * 2;
          const scale = bSize / diameter;

          bCtx.save();
          bCtx.globalCompositeOperation = 'source-over';
          bCtx.clearRect(0, 0, bSize, bSize);
          bCtx.drawImage(
            colorPlateRef.current,
            (drawX - left) * scale,
            (drawY - top) * scale,
            drawW * scale,
            drawH * scale
          );
          bCtx.globalCompositeOperation = 'destination-in';
          const mask = bCtx.createRadialGradient(
            bSize * 0.5,
            bSize * 0.5,
            0,
            bSize * 0.5,
            bSize * 0.5,
            bSize * 0.5
          );
          mask.addColorStop(0, 'rgba(255,255,255,1)');
          mask.addColorStop(0.38, 'rgba(255,255,255,0.88)');
          mask.addColorStop(0.68, 'rgba(255,255,255,0.34)');
          mask.addColorStop(1, 'rgba(255,255,255,0)');
          bCtx.fillStyle = mask;
          bCtx.fillRect(0, 0, bSize, bSize);
          bCtx.restore();

          ctx.save();
          ctx.globalAlpha = 0.72 * bloomStrength;
          ctx.drawImage(bCanvas, left, top, diameter, diameter);
          ctx.restore();

          // Warm candlelit rim sheen around active romantic feature.
          const warmHalo = ctx.createRadialGradient(
            bloomScreenX,
            bloomScreenY,
            bloomScreenRadius * 0.1,
            bloomScreenX,
            bloomScreenY,
            bloomScreenRadius * 1.18
          );
          warmHalo.addColorStop(0, `rgba(255, 224, 190, ${(0.08 * bloomStrength).toFixed(3)})`);
          warmHalo.addColorStop(0.6, `rgba(244, 162, 148, ${(0.045 * bloomStrength).toFixed(3)})`);
          warmHalo.addColorStop(1, 'rgba(7, 7, 9, 0)');
          ctx.fillStyle = warmHalo;
          ctx.beginPath();
          ctx.arc(bloomScreenX, bloomScreenY, bloomScreenRadius * 1.18, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Layer 2B: Manual circular hover/touch photo-reveal lens.
      if (showManualLens && colorPlateRef.current) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(lens.screenX, lens.screenY, manualLensRadius, 0, Math.PI * 2);
        ctx.clip();
        ctx.globalAlpha = 0.68;
        ctx.drawImage(colorPlateRef.current, drawX, drawY, drawW, drawH);
        ctx.restore();
      }

      // Layer 3: COMPLETE readable horizontal multi-language "I love you" phrases.
      const font = fontRef.current;
      const baseFontPx = layout.baseFontSizeNorm * portraitRect.h * effZoom;
      const renderFontPx = Math.max(3.6, baseFontPx);
      const cullMarginX = Math.max(90, renderFontPx * 18);
      const cullMarginY = Math.max(28, renderFontPx * 3);
      const phrases = layout.phrases;
      const isZoomedCrisp = effZoom > 2.0;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${isZoomedCrisp ? '600' : '500'} ${renderFontPx.toFixed(2)}px ${font}`;

      for (let i = 0; i < phrases.length; i += 1) {
        const p: PlacedPhrase = phrases[i];
        let sx = drawX + p.x * drawW;
        let sy = drawY + p.y * drawH;

        if (intro.scatter > 0.002) {
          const disp = intro.scatter * p.scatterDist * Math.max(viewW, viewH) * 0.42;
          sx += Math.cos(p.scatterAngle) * disp;
          sy += Math.sin(p.scatterAngle) * disp;
        }

        if (
          sx < -cullMarginX ||
          sx > viewW + cullMarginX ||
          sy < -cullMarginY ||
          sy > viewH + cullMarginY
        ) {
          continue;
        }

        const pw = p.w * drawW;
        let phraseColorMix = globalColorMix;
        let spotlightLift = 1;

        if (bloomStrength > 0.02) {
          const dist = Math.hypot(sx - bloomScreenX, sy - bloomScreenY);
          const falloffRadius = bloomScreenRadius * 1.15;
          if (dist < falloffRadius) {
            const f = 1 - Math.min(1, dist / Math.max(1, falloffRadius));
            const smooth = f * f * (3 - 2 * f);
            phraseColorMix = Math.max(phraseColorMix, smooth * bloomStrength * 1.05);
            spotlightLift = Math.max(spotlightLift, 1 + smooth * bloomStrength * 0.28);
          }
        }

        if (showManualLens) {
          const dist = Math.hypot(sx - lens.screenX, sy - lens.screenY);
          if (dist < manualLensRadius * 1.05) {
            const falloff = 1 - Math.min(1, dist / (manualLensRadius * 1.05));
            phraseColorMix = Math.max(phraseColorMix, Math.min(1, falloff * 1.35));
            spotlightLift = Math.max(spotlightLift, 1 + falloff * 0.16);
          }
        }

        const brightnessBoost =
          (1 + (isZoomedCrisp ? zoomColorMix * 0.2 : 0) + intro.colorMix * 0.22) *
          spotlightLift;
        const baseAlpha = Math.min(
          1,
          (0.24 + p.luma * 0.72) *
            Math.min(1, p.alpha * 1.15) *
            (spotlightLift > 1.05 ? 1.14 : 1) *
            (isZoomedCrisp || intro.colorMix > 0.2 ? 1.1 : 1)
        );

        if (phraseColorMix > 0.04) {
          const gray = Math.round(Math.min(255, (58 + p.luma * 197) * brightnessBoost));
          const r = Math.min(
            255,
            Math.round(gray + (p.r * 1.16 * brightnessBoost - gray) * Math.min(1, phraseColorMix))
          );
          const g = Math.min(
            255,
            Math.round(gray + (p.g * 1.12 * brightnessBoost - gray) * Math.min(1, phraseColorMix))
          );
          const b = Math.min(
            255,
            Math.round(gray + (p.b * 1.12 * brightnessBoost - gray) * Math.min(1, phraseColorMix))
          );
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${baseAlpha.toFixed(3)})`;
        } else {
          const contrastSpan = Math.max(
            Math.abs(p.lumaL - p.luma),
            Math.abs(p.lumaR - p.luma),
            Math.abs(p.lumaL - p.lumaR)
          );

          if (contrastSpan > 0.15 && pw > 8) {
            const gL = Math.round(52 + p.lumaL * 203);
            const gM = Math.round(52 + p.luma * 203);
            const gR = Math.round(52 + p.lumaR * 203);
            const grad = ctx.createLinearGradient(sx - pw * 0.5, sy, sx + pw * 0.5, sy);
            grad.addColorStop(0, `rgba(${gL}, ${gL}, ${gL}, ${baseAlpha.toFixed(3)})`);
            grad.addColorStop(0.5, `rgba(${gM}, ${gM}, ${gM}, ${baseAlpha.toFixed(3)})`);
            grad.addColorStop(1, `rgba(${gR}, ${gR}, ${gR}, ${baseAlpha.toFixed(3)})`);
            ctx.fillStyle = grad;
          } else {
            const gray = Math.round(52 + p.luma * 203);
            ctx.fillStyle = `rgba(${gray}, ${gray}, ${gray}, ${baseAlpha.toFixed(3)})`;
          }
        }

        ctx.fillText(p.text, sx, sy);
      }

      ctx.restore();

      // Layer 4: Crisp hairline rim on manual hover/touch lens only.
      if (showManualLens) {
        ctx.save();
        ctx.strokeStyle = 'rgba(253, 224, 171, 0.42)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(lens.screenX, lens.screenY, manualLensRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Layer 5: Gentle cinematic vignette darkening subtly during romantic close-ups.
      const edgeVig = ctx.createRadialGradient(
        cx,
        cy,
        Math.min(viewW, viewH) * 0.28,
        cx,
        cy,
        Math.max(viewW, viewH) * 0.72
      );
      edgeVig.addColorStop(0, 'rgba(7, 7, 9, 0)');
      edgeVig.addColorStop(1, `rgba(7, 7, 9, ${(0.56 + vignetteBoost).toFixed(3)})`);
      ctx.fillStyle = edgeVig;
      ctx.fillRect(0, 0, viewW, viewH);

      emitCaptionIfChanged(activeStopId, activeCaption);

      if (keepAnimating) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    const requestDraw = () => {
      if (rafId || disposed) return;
      rafId = window.requestAnimationFrame(render);
    };
    drawRequestRef.current = requestDraw;

    // Hit-test phrase currently under screen pointer `(sx, sy)` for subtle bottom badge.
    const findPhraseAtScreen = (
      sx: number,
      sy: number
    ): MosaicCanvasMetrics['caption'] => {
      const layout = layoutRef.current;
      if (!layout) return null;
      const { width: viewW, height: viewH } = sizeRef.current;
      const portraitRect = computePortraitRect(viewW, viewH, layout.aspectRatio);
      const cam = cameraRef.current;
      const cx = viewW * 0.5;
      const cy = viewH * 0.5;
      const drawX = cx + (portraitRect.x - cx) * cam.zoom + cam.panX;
      const drawY = cy + (portraitRect.y - cy) * cam.zoom + cam.panY;
      const drawW = portraitRect.w * cam.zoom;
      const drawH = portraitRect.h * cam.zoom;

      const nx = (sx - drawX) / Math.max(1, drawW);
      const ny = (sy - drawY) / Math.max(1, drawH);

      let best: PlacedPhrase | null = null;
      let bestDist = Infinity;
      for (let i = 0; i < layout.phrases.length; i += 1) {
        const p = layout.phrases[i];
        const dy = Math.abs(p.y - ny);
        if (dy > layout.rowHeightNorm * 0.9) continue;
        const dx = Math.abs(p.x - nx);
        if (dx > p.w * 0.65 + 0.03) continue;
        const d = dx + dy * 2;
        if (d < bestDist) {
          bestDist = d;
          best = p;
        }
      }

      if (!best) return null;
      return {
        label: best.language,
        language: best.language,
        phrase: best.fullPhrase,
        transliteration: best.transliteration,
        direction: best.direction,
      };
    };

    const activePointers = new Map<number, { x: number; y: number }>();
    let lastPinchDist: number | null = null;
    let isDragging = false;
    let lastDragX = 0;
    let lastDragY = 0;
    let lastTapTime = 0;

    const getLocalPos = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      introDoneRef.current = true;
      cameraAnimRef.current = null;
      stopAutoPlayImmediately();
      const pos = getLocalPos(event.clientX, event.clientY);
      const { width, height } = sizeRef.current;
      const factor = Math.exp(-event.deltaY * 0.0018);
      cameraRef.current = zoomAtPoint(
        cameraRef.current,
        cameraRef.current.zoom * factor,
        pos.x,
        pos.y,
        width,
        height
      );
      lensRef.current = { active: true, screenX: pos.x, screenY: pos.y };
      hoveredPhraseRef.current = findPhraseAtScreen(pos.x, pos.y);
      requestDraw();
    };

    const onPointerDown = (event: PointerEvent) => {
      introDoneRef.current = true;
      cameraAnimRef.current = null;
      stopAutoPlayImmediately();
      container.setPointerCapture?.(event.pointerId);
      const pos = getLocalPos(event.clientX, event.clientY);
      activePointers.set(event.pointerId, pos);

      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        lastPinchDist = computePinchDistance(pts[0], pts[1]);
        isDragging = false;
        return;
      }

      const now = performance.now();
      if (event.pointerType === 'touch' && now - lastTapTime < 280) {
        lastTapTime = 0;
        const { width, height } = sizeRef.current;
        const targetZoom = cameraRef.current.zoom > 1.8 ? 1.0 : 3.2;
        const to =
          targetZoom === 1.0
            ? { ...RESTING_CAMERA }
            : zoomAtPoint(cameraRef.current, targetZoom, pos.x, pos.y, width, height);
        cameraAnimRef.current = {
          from: { ...cameraRef.current },
          to,
          startMs: now,
          durationMs: reducedMotionRef.current ? 1 : 420,
        };
        requestDraw();
        return;
      }
      lastTapTime = now;

      isDragging = event.pointerType === 'mouse' || cameraRef.current.zoom > 1.08;
      lastDragX = pos.x;
      lastDragY = pos.y;
      lensRef.current = { active: true, screenX: pos.x, screenY: pos.y };
      hoveredPhraseRef.current = findPhraseAtScreen(pos.x, pos.y);
      requestDraw();
    };

    const onPointerMove = (event: PointerEvent) => {
      const pos = getLocalPos(event.clientX, event.clientY);
      if (activePointers.has(event.pointerId)) {
        activePointers.set(event.pointerId, pos);
      }

      // If auto-play is running and user simply hovers without pressing, stop gently
      // ONLY on deliberate press/wheel/drag/touch so passive cursor placement on load
      // doesn't accidentally kill the opening cinematic film.
      if (autoPlayRef.current && activePointers.size === 0) {
        return;
      }

      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = computePinchDistance(pts[0], pts[1]);
        const mid = computePinchMidpoint(pts[0], pts[1]);
        const { width, height } = sizeRef.current;
        if (lastPinchDist !== null && lastPinchDist > 8) {
          const ratio = dist / lastPinchDist;
          cameraRef.current = zoomAtPoint(
            cameraRef.current,
            cameraRef.current.zoom * ratio,
            mid.x,
            mid.y,
            width,
            height
          );
        }
        lastPinchDist = dist;
        lensRef.current = { active: true, screenX: mid.x, screenY: mid.y };
        hoveredPhraseRef.current = findPhraseAtScreen(mid.x, mid.y);
        requestDraw();
        return;
      }

      if (isDragging && activePointers.size === 1) {
        const dx = pos.x - lastDragX;
        const dy = pos.y - lastDragY;
        lastDragX = pos.x;
        lastDragY = pos.y;
        const { width, height } = sizeRef.current;
        cameraRef.current = panCamera(cameraRef.current, dx, dy, width, height);
      }

      lensRef.current = { active: true, screenX: pos.x, screenY: pos.y };
      hoveredPhraseRef.current = findPhraseAtScreen(pos.x, pos.y);
      requestDraw();
    };

    const endPointer = (event: PointerEvent) => {
      activePointers.delete(event.pointerId);
      if (activePointers.size < 2) lastPinchDist = null;
      if (activePointers.size === 0) {
        isDragging = false;
        if (event.pointerType === 'touch') {
          lensRef.current = { ...lensRef.current, active: false };
          hoveredPhraseRef.current = null;
          requestDraw();
        }
      }
    };

    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && activePointers.size === 0) {
        lensRef.current = { ...lensRef.current, active: false };
        hoveredPhraseRef.current = null;
        requestDraw();
      }
    };

    const onDoubleClick = (event: MouseEvent) => {
      introDoneRef.current = true;
      stopAutoPlayImmediately();
      const pos = getLocalPos(event.clientX, event.clientY);
      const { width, height } = sizeRef.current;
      const targetZoom = cameraRef.current.zoom > 1.8 ? 1.0 : 3.2;
      const to =
        targetZoom === 1.0
          ? { ...RESTING_CAMERA }
          : zoomAtPoint(cameraRef.current, targetZoom, pos.x, pos.y, width, height);
      cameraAnimRef.current = {
        from: { ...cameraRef.current },
        to,
        startMs: performance.now(),
        durationMs: reducedMotionRef.current ? 1 : 420,
      };
      requestDraw();
    };

    updateCanvasSize();
    requestDraw();

    const resizeObserver = new ResizeObserver(() => {
      updateCanvasSize();
      requestDraw();
    });
    resizeObserver.observe(container);

    container.addEventListener('wheel', onWheel, { passive: false });
    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', endPointer);
    container.addEventListener('pointercancel', endPointer);
    container.addEventListener('pointerleave', onPointerLeave);
    container.addEventListener('dblclick', onDoubleClick);

    return () => {
      disposed = true;
      resizeObserver.disconnect();
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', endPointer);
      container.removeEventListener('pointercancel', endPointer);
      container.removeEventListener('pointerleave', onPointerLeave);
      container.removeEventListener('dblclick', onDoubleClick);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [ready]);

  return (
    <div
      ref={containerRef}
      data-testid="mosaic-canvas-wrapper"
      data-ready={ready ? 'true' : 'false'}
      style={{ fontVariantLigatures: 'none' }}
      className={`relative h-full w-full touch-none select-none cursor-grab active:cursor-grabbing ${className}`}
    >
      <canvas
        ref={canvasRef}
        data-testid="mosaic-canvas"
        aria-label="Interactive full-viewport portrait mosaic formed from readable I love you phrases across 52 languages"
        role="img"
        className="block h-full w-full"
      />
      {loadError && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#070709]/95 p-6 text-center">
          <p className="font-mono text-xs text-[#9ca3af]">{loadError}</p>
        </div>
      )}
    </div>
  );
}
