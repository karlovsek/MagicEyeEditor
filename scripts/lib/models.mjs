import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** The only ONNX runtime build that transformers.js requests. */
export const ORT_FILES = ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm'];

/**
 * Models to download, each with only the files wanted.
 * @param {{ models: { id: string, repo: string, files: string[], optional: boolean, optionalDtypes?: string[] }[] }} registry
 * @param {{ all?: boolean, base?: boolean, fp16?: boolean }} options
 */
export function selectModels(registry, { all = false, base = false, fp16 = false } = {}) {
  return registry.models
    .filter((m) => all || !m.optional || (base && m.id === 'da2-base'))
    .map((m) => {
      const skipped = (m.optionalDtypes ?? []).filter((d) => !all && !(fp16 && d === 'fp16'));
      return { ...m, files: m.files.filter((f) => !skipped.some((d) => f.endsWith(`_${d}.onnx`))) };
    });
}

/**
 * Model and runtime files left over from earlier downloads, relative to `out`. Only looks inside the
 * folders of registered models and `ort/`, and only at the file types this script writes there.
 */
export function staleFiles(out, registry, selected) {
  const keep = new Set([...ORT_FILES.map((f) => `ort/${f}`), ...selected.flatMap((m) => m.files.map((f) => `${m.repo}/${f}`))]);
  const list = (dir, pattern) =>
    existsSync(join(out, dir)) ? readdirSync(join(out, dir)).filter((f) => pattern.test(f)).map((f) => `${dir}/${f}`) : [];
  const found = [
    ...list('ort', /^ort-wasm.*\.(wasm|mjs)$/),
    ...registry.models.flatMap((m) => [...list(m.repo, /config\.json$/), ...list(`${m.repo}/onnx`, /\.onnx$/)]),
  ];
  return found.filter((f) => !keep.has(f));
}
