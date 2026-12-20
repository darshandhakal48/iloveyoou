export * from './phase1-mosaic-engine';
export * from './phase2-spotlight-shader';
export * from './phase3-camera-choreography';

export const ENGINE_PHASE_STATUS = {
  phase0Shell: 'complete',
  phase1Mosaic: 'stub-phase-0',
  phase2Spotlight: 'stub-phase-0',
  phase3Camera: 'stub-phase-0',
} as const;
