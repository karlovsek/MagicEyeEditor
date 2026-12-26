import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import registry from '../../src/core/depth/models.json' with { type: 'json' };
import { ORT_FILES, selectModels, staleFiles } from './models.mjs';

const SMALL = 'onnx-community/depth-anything-v2-small';
const BASE = 'onnx-community/depth-anything-v2-base';
const files = (options) => selectModels(registry, options).flatMap((m) => m.files.map((f) => `${m.repo}/${f}`));

describe('selectModels', () => {
  it('leaves out the optional model and precision by default', () => {
    expect(files()).toContain(`${SMALL}/onnx/model_q4f16.onnx`);
    expect(files().filter((f) => f.includes('fp16.onnx') && !f.includes('q4f16'))).toEqual([]);
    expect(files().some((f) => f.startsWith(BASE))).toBe(false);
  });

  it('adds them with the flags', () => {
    expect(files({ fp16: true })).toContain(`${SMALL}/onnx/model_fp16.onnx`);
    expect(files({ base: true })).toContain(`${BASE}/onnx/model_q4f16.onnx`);
    expect(files({ all: true })).toEqual(files({ fp16: true, base: true }));
  });
});

describe('staleFiles', () => {
  let out;
  const put = (f) => {
    mkdirSync(dirname(join(out, f)), { recursive: true });
    writeFileSync(join(out, f), '');
  };
  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'models-'));
  });
  afterEach(() => rmSync(out, { recursive: true, force: true }));

  it('lists unselected model and runtime files and nothing else', () => {
    const kept = [...files(), ...ORT_FILES.map((f) => `ort/${f}`), 'manifest.json', 'other/model/onnx/x.onnx', `${SMALL}/notes.txt`];
    const stale = ['ort/ort-wasm-simd-threaded.jsep.wasm', `${SMALL}/onnx/model_fp16.onnx`, `${BASE}/config.json`];
    [...kept, ...stale].forEach(put);
    expect(staleFiles(out, registry, selectModels(registry)).sort()).toEqual([...stale].sort());
  });

  it('copes with an empty folder', () => {
    expect(staleFiles(out, registry, selectModels(registry))).toEqual([]);
  });
});
