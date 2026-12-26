import { DEFAULT_PARAMS, type StereogramParams } from './types';

export interface BuiltinPreset {
  name: string;
  description: string;
  params: Partial<StereogramParams>;
}

const { dpi, eyeSepInches, mu, depthMin, depthMax } = DEFAULT_PARAMS;
const SCREEN = { dpi, eyeSepInches, mu, depthMin, depthMax };

/** Shared by the presets modelled on reference images: near the full depth range, a texture and no alignment dots. */
const REFERENCE: Partial<StereogramParams> = {
  eyeSepInches: 2.5,
  depthMin: 0,
  depthMax: 0.98,
  mode: 'pattern',
  pattern: { tileScale: 1 },
  viewing: 'parallel',
  invertDepth: false,
  fit: 'contain',
  helperDots: false,
};

export const PRESETS: BuiltinPreset[] = [
  {
    name: 'Easy to see',
    description: 'Screen defaults: 3 cm repeat, gentle 13 % disparity.',
    params: SCREEN,
  },
  {
    name: 'Deeper',
    description: 'Full depth range; more pop, takes longer to fuse.',
    params: { ...SCREEN, depthMax: 1 },
  },
  {
    name: 'Subtle',
    description: 'Shallow relief for busy or detailed masks.',
    params: { ...SCREEN, depthMax: 0.45 },
  },
  {
    name: 'Print 150 dpi',
    description: 'Same 3 cm repeat on a 150 dpi print.',
    params: { ...SCREEN, dpi: 150 },
  },
  {
    name: 'Print 300 dpi',
    description: 'Same 3 cm repeat on a 300 dpi print.',
    params: { ...SCREEN, dpi: 300 },
  },
  // These two reproduce the geometry measured from reference stereograms; the matching masks are in the library.
  {
    name: 'Candle (tall, fine depth)',
    description: '1688 × 3000 for the Candle mask: 4 repeats across, 21 % disparity.',
    params: { ...REFERENCE, width: 1688, height: 3000, dpi: 337.6, mu: 0.35 },
  },
  {
    name: 'Shark (4K, strong depth)',
    description: '3840 × 2160 for the Shark mask: 12 repeats across, 30 % disparity.',
    params: { ...REFERENCE, width: 3840, height: 2160, dpi: 256, mu: 0.47 },
  },
];
