import { describe, expect, it } from 'vitest';
import { depthModelOptions, depthModels, MODELS, offeredDtypes, pickDtype, type ModelsManifest } from './modelRegistry';

/** Manifest with every registered file except those matching `without`. */
function manifest(without?: RegExp): ModelsManifest {
  const models = MODELS.map(({ id, repo, files }) => ({
    id,
    repo,
    files: files.filter((f) => !without?.test(f)).map((path) => ({ path, size: 1 })),
  }));
  return { fetchedAt: '', ort: true, models };
}
const withoutFp16 = manifest(/_fp16\.onnx$/);
const small = depthModels()[0];

describe('model pickers', () => {
  it('falls back to a dtype the model has', () => {
    expect(pickDtype(['q4f16', 'fp16'], 'fp16')).toBe('fp16');
    expect(pickDtype(['q4f16'], 'fp16')).toBe('q4f16');
    expect(pickDtype([], 'fp16')).toBe('fp16');
  });

  it('shows the size of the variant that is loaded, not of all files', () => {
    expect(depthModelOptions('q4f16', manifest()).map((o) => o.description)).toEqual(['Fast, ~19 MB', 'Better detail, ~70 MB']);
    expect(depthModelOptions('fp16', manifest()).map((o) => o.description)).toEqual(['Fast, ~50 MB', 'Better detail, ~70 MB']);
  });

  it('offers an optional precision only when it was downloaded', () => {
    expect(offeredDtypes(small, manifest())).toEqual(['q4f16', 'fp16']);
    expect(offeredDtypes(small, withoutFp16)).toEqual(['q4f16']);
    expect(offeredDtypes(small, null)).toEqual(['q4f16']);
  });

  it('shows the size of the precision that will be used when the preferred one is missing', () => {
    expect(depthModelOptions('fp16', withoutFp16)[0].description).toBe('Fast, ~19 MB');
  });

  it('knows the size of every dtype of every depth model', () => {
    for (const m of depthModels()) expect(Object.keys(m.dtypeMb ?? {})).toEqual(m.dtypes);
  });
});
