import type { StereogramParams } from './types';

export interface BuiltinPreset {
  name: string;
  description: string;
  params: Partial<StereogramParams>;
}

const SCREEN = { dpi: 96, eyeSepInches: 2.5, mu: 1 / 3, depthMin: 0 } as const;

export const PRESETS: BuiltinPreset[] = [
  {
    name: 'Easy to see',
    description: 'Screen defaults: 3 cm repeat, gentle 12.5 % disparity.',
    params: { ...SCREEN, depthMax: 0.65 },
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
    params: { ...SCREEN, dpi: 150, depthMax: 0.65 },
  },
  {
    name: 'Print 300 dpi',
    description: 'Same 3 cm repeat on a 300 dpi print.',
    params: { ...SCREEN, dpi: 300, depthMax: 0.65 },
  },
];
