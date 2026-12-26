import { describe, expect, it } from 'vitest';
import { depthModelOptions, depthModels, pickDtype } from './modelRegistry';

describe('model pickers', () => {
  it('falls back to a dtype the model has', () => {
    expect(pickDtype(['q4f16', 'fp16'], 'fp16')).toBe('fp16');
    expect(pickDtype(['q4f16'], 'fp16')).toBe('q4f16');
    expect(pickDtype([], 'fp16')).toBe('fp16');
  });

  it('shows the size of the variant that is loaded, not of all files', () => {
    expect(depthModelOptions('q4f16').map((o) => o.description)).toEqual(['Fast, ~19 MB', 'Better detail, ~70 MB']);
    expect(depthModelOptions('fp16').map((o) => o.description)).toEqual(['Fast, ~50 MB', 'Better detail, ~70 MB']);
  });

  it('knows the size of every dtype of every depth model', () => {
    for (const m of depthModels()) expect(Object.keys(m.dtypeMb ?? {})).toEqual(m.dtypes);
  });
});
