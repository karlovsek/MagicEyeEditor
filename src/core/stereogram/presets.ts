import type { StereogramParams } from './types';

export interface BuiltinPreset {
  name: string;
  description: string;
  params: Partial<StereogramParams>;
}

export const PRESETS: BuiltinPreset[] = [
  {
    name: 'Screen (72 dpi)',
    description: 'Comfortable on a monitor at arm’s length.',
    params: { dpi: 72, eyeSepInches: 2.5, mu: 1 / 3, depthMin: 0, depthMax: 1 },
  },
  {
    name: 'Print (150 dpi)',
    description: 'Separations scaled for a 150 dpi print.',
    params: { dpi: 150, eyeSepInches: 2.5, mu: 1 / 3 },
  },
  {
    name: 'Strong depth',
    description: 'Larger disparity range; harder to fuse but more pop.',
    params: { mu: 0.5, depthMin: 0, depthMax: 1 },
  },
  {
    name: 'Subtle depth',
    description: 'Gentle relief that is easy to see.',
    params: { mu: 0.25, depthMin: 0, depthMax: 0.7 },
  },
];
