import { WORKER_LOG_CHANNEL } from './logChannel';

/** Diagnostics for a worker: publishes to the page console and reports uncaught errors. */
export function createTrace(source: string): (...args: unknown[]) => void {
  const log = new BroadcastChannel(WORKER_LOG_CHANNEL);
  const trace = (...args: unknown[]) =>
    log.postMessage([source, ...args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : a))]);
  self.addEventListener('error', (e) => trace('error', e.message));
  self.addEventListener('unhandledrejection', (e) => trace('unhandledrejection', String(e.reason)));
  return trace;
}
