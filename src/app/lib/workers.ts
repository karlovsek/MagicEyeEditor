import { wrap, type Remote } from 'comlink';
import type { StereogramApi } from '@/workers/stereogram.worker';

let stereogram: Remote<StereogramApi> | null = null;

/** Lazily-created singleton render worker. */
export function stereogramWorker(): Remote<StereogramApi> {
  if (!stereogram) {
    const w = new Worker(new URL('../../workers/stereogram.worker.ts', import.meta.url), { type: 'module' });
    stereogram = wrap<StereogramApi>(w);
  }
  return stereogram;
}
