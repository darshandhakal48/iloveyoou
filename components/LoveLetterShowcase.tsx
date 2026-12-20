'use client';

import { MousePointerClick, Pause, Play, RotateCcw } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { CORE_LANGUAGE_COUNT } from '@/lib/data/love-phrases';
import { PORTRAIT_ASSET } from '@/lib/data/regions';
import MosaicCanvas, {
  type MosaicCanvasMetrics,
} from '@/src/components/MosaicCanvas';
import { formatCount } from '@/src/lib/camera';

export default function LoveLetterShowcase() {
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [resetViewKey, setResetViewKey] = useState(0);
  const [replayKey, setReplayKey] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  const [wordCount, setWordCount] = useState(0);
  const [caption, setCaption] = useState<MosaicCanvasMetrics['caption']>(null);

  // Honor OS `prefers-reduced-motion` preference reactively (disables auto-tour).
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      setReducedMotion(mql.matches);
      if (mql.matches) setIsAutoPlaying(false);
    };
    sync();
    mql.addEventListener('change', sync);
    return () => mql.removeEventListener('change', sync);
  }, []);

  const handleMetricsChange = useCallback((metrics: MosaicCanvasMetrics) => {
    setWordCount(metrics.activeWordCount);
    setCaption(metrics.caption);
  }, []);

  const handleAutoPlayChange = useCallback((playing: boolean) => {
    setIsAutoPlaying(playing);
  }, []);

  const handleUserInteract = useCallback(() => {
    setHasInteracted(true);
  }, []);

  const handleToggleAutoPlay = useCallback(() => {
    setHasInteracted(true);
    setIsAutoPlaying((prev) => !prev);
  }, []);

  const handleResetPortrait = useCallback(() => {
    setHasInteracted(true);
    setIsAutoPlaying(false);
    setResetViewKey((k) => k + 1);
  }, []);

  const handleReplay = useCallback(() => {
    if (!reducedMotion) {
      setIsAutoPlaying(true);
    }
    setReplayKey((k) => k + 1);
  }, [reducedMotion]);

  // Keyboard shortcuts: Space toggles Play/Stop, R replays, 0/Escape resets view.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        setHasInteracted(true);
        setIsAutoPlaying((prev) => !prev);
      } else if (event.key === 'r' || event.key === 'R') {
        handleReplay();
      } else if (event.key === '0' || event.key === 'Escape') {
        handleResetPortrait();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleReplay, handleResetPortrait]);

  return (
    <MotionConfig reducedMotion="user">
      <main
        aria-label="Every Word Is You interactive portrait"
        data-testid="full-viewport-stage"
        data-autoplay={isAutoPlaying ? 'true' : 'false'}
        className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#070709]"
      >
        {/* Full-bleed edge-to-edge interactive canvas (desktop & mobile) */}
        <div className="relative flex-1 min-h-0 w-full overflow-hidden">
          <MosaicCanvas
            src={PORTRAIT_ASSET.primarySrc}
            isAutoPlaying={isAutoPlaying}
            onAutoPlayChange={handleAutoPlayChange}
            onUserInteract={handleUserInteract}
            replayKey={replayKey}
            resetViewKey={resetViewKey}
            reducedMotion={reducedMotion}
            onMetricsChange={handleMetricsChange}
          />

          {/* Soft top gradient scrim ensuring serene readability over zoomed close-ups */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#070709] via-[#070709]/76 to-transparent sm:h-36"
          />

          {/* Top-left romantic title only (top-right corner completely cleared) */}
          <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-start px-5 pt-4 sm:px-8 sm:pt-6">
            <div className="min-w-0">
              <h1 className="font-serif text-[22px] font-medium leading-none tracking-[0.01em] text-[#f5f3f0] sm:text-[28px]">
                Every Word Is You
              </h1>
              <p className="mt-1.5 font-sans text-[11.5px] leading-tight tracking-[0.01em] text-[#9ca3af] sm:text-[12.5px]">
                said fifty-two ways, all for you
              </p>
              <dl className="mt-1.5 flex items-center gap-2 font-mono text-[10.5px] tabular-nums text-[#9ca3af]">
                <div className="flex items-baseline gap-1">
                  <dt className="text-[#6b7280]">words</dt>
                  <dd
                    data-testid="hud-words"
                    className="font-medium text-[#e5e7eb]"
                  >
                    {formatCount(wordCount)}
                  </dd>
                </div>
                <span aria-hidden="true" className="text-[#3f4552]">
                  ·
                </span>
                <div className="flex items-baseline gap-1">
                  <dt className="text-[#6b7280]">langs</dt>
                  <dd
                    data-testid="hud-langs"
                    className="font-medium text-[#e5e7eb]"
                  >
                    {CORE_LANGUAGE_COUNT}
                  </dd>
                </div>
              </dl>
            </div>
          </header>

          {/* Whisper-quiet poetic phrase caption during romantic stops/hover,
              OR first-time interactive cue inviting visitors to touch/scroll/zoom */}
          <AnimatePresence mode="wait">
            {caption ? (
              <motion.div
                key={`${caption.label}-${caption.phrase}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                data-testid="phrase-readout-pill"
                className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4 sm:bottom-5"
              >
                <div className="flex max-w-[90vw] flex-col items-center gap-0.5 rounded-xl border border-white/10 bg-[#080a0e]/84 px-4 py-2 backdrop-blur-md shadow-[0_8px_30px_rgba(0,0,0,0.65)] sm:max-w-[460px]">
                  <div className="flex max-w-full items-center gap-2">
                    <span className="shrink-0 font-mono text-[9.5px] font-medium uppercase tracking-[0.14em] text-[#fde68a]">
                      {caption.label}
                    </span>
                    <span aria-hidden="true" className="text-[#4b5563]">
                      ·
                    </span>
                    <span
                      dir={caption.direction}
                      className="truncate py-0.5 font-serif text-[15px] italic leading-[1.35] text-[#f5f3f0] sm:text-[16px]"
                    >
                      {caption.phrase}
                    </span>
                  </div>
                  {caption.transliteration && (
                    <span className="truncate font-sans text-[10.5px] leading-snug tracking-[0.02em] text-[#a1a7b3]">
                      {caption.transliteration}
                    </span>
                  )}
                </div>
              </motion.div>
            ) : (
              !hasInteracted && (
                <motion.div
                  key="interactive-cue"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.55, delay: 0.6, ease: [0.16, 1, 0.3, 1] }}
                  data-testid="interactive-cue"
                  className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4 sm:bottom-5"
                >
                  <div className="flex items-center gap-2 rounded-full border border-white/12 bg-[#0b0d12]/78 px-3.5 py-1.5 backdrop-blur-md shadow-[0_6px_24px_rgba(0,0,0,0.55)]">
                    <MousePointerClick
                      className="h-3.5 w-3.5 shrink-0 text-[#fde68a]"
                      aria-hidden="true"
                    />
                    <span className="font-sans text-[11px] tracking-[0.015em] text-[#e5e7eb] sm:hidden">
                      Touch, pinch &amp; drag to explore
                    </span>
                    <span className="hidden font-sans text-[11.5px] tracking-[0.015em] text-[#e5e7eb] sm:inline">
                      Interactive portrait · scroll, drag &amp; hover to explore
                    </span>
                  </div>
                </motion.div>
              )
            )}
          </AnimatePresence>

          {/* Soft bottom gradient tying canvas seamlessly into minimal control bar */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#070709] via-[#070709]/60 to-transparent"
          />
        </div>

        {/* Full-width minimal bottom control bar (yellow progress bar removed) */}
        <footer className="relative z-20 shrink-0 border-t border-[#1c2029] bg-[#080a0e]/94 backdrop-blur-md">
          <div className="flex w-full flex-col items-center gap-2 px-4 py-2.5 sm:flex-row sm:justify-between sm:gap-3 sm:px-8 sm:py-3">
            {/* Persistent, quiet interaction guide visible on both mobile and desktop */}
            <p className="flex items-center gap-1.5 whitespace-nowrap font-mono text-[9.5px] tracking-[0.05em] text-[#8a919e] sm:text-[10px]">
              <MousePointerClick
                className="h-3 w-3 shrink-0 text-[#6b7280]"
                aria-hidden="true"
              />
              <span className="sm:hidden">
                pinch to zoom · drag to pan · tap to reveal
              </span>
              <span className="hidden sm:inline">
                scroll to zoom · drag to pan · hover to reveal
              </span>
            </p>

            <div className="flex items-center gap-2.5">
              {/* Clearly visible Stop / Play toggle for automatic cinematic tour */}
              <button
                type="button"
                onClick={handleToggleAutoPlay}
                data-testid="autoplay-toggle"
                aria-pressed={isAutoPlaying}
                aria-label={
                  isAutoPlaying
                    ? 'Stop automatic cinematic animation'
                    : 'Play automatic cinematic animation'
                }
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-3.5 py-1.5 font-mono text-[10.5px] font-medium tracking-[0.06em] transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#fde68a] ${
                  isAutoPlaying
                    ? 'border-[#fde68a]/45 bg-[#1b1710] text-[#fde68a] hover:border-[#fde68a]/75 hover:bg-[#241e14]'
                    : 'border-[#f5f3f0] bg-[#f5f3f0] text-[#070709] hover:bg-white'
                }`}
              >
                {isAutoPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>Play</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleResetPortrait}
                aria-label="Reset view to full portrait"
                className="whitespace-nowrap rounded-md border border-[#2c313d] bg-[#14171f] px-3 py-1.5 font-mono text-[10.5px] tracking-[0.08em] text-[#e5e7eb] transition-colors hover:border-[#42495a] hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#fde68a]"
              >
                PORTRAIT
              </button>

              <button
                type="button"
                onClick={handleReplay}
                aria-label="Replay opening animation"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#242934] bg-[#11141b] px-3 py-1.5 font-mono text-[10.5px] tracking-[0.04em] text-[#cbd5e1] transition-colors hover:border-[#343b49] hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#fde68a]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Replay</span>
              </button>
            </div>
          </div>
        </footer>
      </main>
    </MotionConfig>
  );
}
