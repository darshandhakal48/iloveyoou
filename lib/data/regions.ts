import type { PortraitAssetConfig, RegionId, RegionSpec } from '../types';

/**
 * Locked portrait subject assets attached by the user.
 * `primarySrc` is the tight 304×405 RGBA transparent cutout;
 * `fullCutoutSrc` is reserved for future Phase 1–3 wide zoom-out staging.
 */
export const PORTRAIT_ASSET: PortraitAssetConfig = {
  primarySrc: '/assets/aistudio/1000155296_88a45455.png',
  fullCutoutSrc: '/assets/aistudio/1000155296__1__b4699f75.png',
  width: 304,
  height: 405,
  alt: 'Monochrome and spotlighted portrait subject rendered from 7,000 multilingual declarations of love',
};

export const REGION_ORDER: readonly RegionId[] = [
  'PORTRAIT',
  'EYE',
  'LIPS',
  'RING',
  'HAIR',
  'VERS',
];

/**
 * Spotlight regions calibrated to the visual features of
 * /assets/aistudio/1000155296_88a45455.png (normalized 0..1 coordinates).
 */
export const REGIONS: Record<RegionId, RegionSpec> = {
  PORTRAIT: {
    id: 'PORTRAIT',
    label: 'PORTRAIT',
    description: 'Full monochrome portrait formed from 7,000 phrases',
    codeLineIndex: 3, // words.become(myPhoto).blackAndWhite()
    anchor: { x: 0.5, y: 0.39 },
    spotlightRadius: 0.85,
    zoom: 1.0,
    sceneState: 'OUT · gathering',
    progressPct: 42,
    accentHex: '#e5e7eb',
    colorReveal: 0.08,
  },
  EYE: {
    id: 'EYE',
    label: 'EYE',
    description: 'Spotlight focused on her gaze',
    codeLineIndex: 4, // cursor.visit(eye, lips, ring, hair)
    anchor: { x: 0.47, y: 0.295 },
    spotlightRadius: 0.26,
    zoom: 2.35,
    sceneState: 'colour · shine',
    progressPct: 58,
    accentHex: '#f59e0b',
    colorReveal: 1.0,
  },
  LIPS: {
    id: 'LIPS',
    label: 'LIPS',
    description: 'Spotlight focused on her smile',
    codeLineIndex: 4, // cursor.visit(eye, lips, ring, hair)
    anchor: { x: 0.565, y: 0.415 },
    spotlightRadius: 0.24,
    zoom: 2.45,
    sceneState: 'colour · shine',
    progressPct: 68,
    accentHex: '#f43f5e',
    colorReveal: 1.0,
  },
  RING: {
    id: 'RING',
    label: 'RING',
    description: 'Spotlight focused on the silver wrist bangle and hand',
    codeLineIndex: 5, // spot.colour().shine().float()
    anchor: { x: 0.825, y: 0.485 },
    spotlightRadius: 0.25,
    zoom: 2.2,
    sceneState: 'colour · shine',
    progressPct: 79,
    accentHex: '#d4d4d8',
    colorReveal: 1.0,
  },
  HAIR: {
    id: 'HAIR',
    label: 'HAIR',
    description: 'Spotlight focused on the lavender clip and dark waves',
    codeLineIndex: 5, // spot.colour().shine().float()
    anchor: { x: 0.23, y: 0.22 },
    spotlightRadius: 0.27,
    zoom: 2.15,
    sceneState: 'colour · shine',
    progressPct: 86,
    accentHex: '#c4b5fd',
    colorReveal: 1.0,
  },
  VERS: {
    id: 'VERS',
    label: 'VERS',
    description: 'Multilingual verse preview cycling across 52+ scripts',
    codeLineIndex: 6, // camera.zoomIn('I love you') // loop
    anchor: { x: 0.5, y: 0.46 },
    spotlightRadius: 0.65,
    zoom: 1.18,
    sceneState: 'loop',
    progressPct: 96,
    accentHex: '#fb7185',
    colorReveal: 0.32,
  },
};

export const REGION_LIST: readonly RegionSpec[] = REGION_ORDER.map(
  (id) => REGIONS[id]
);
