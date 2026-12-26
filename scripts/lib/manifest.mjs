import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';

/**
 * @typedef {{
 *   id: string, kind: 'pattern'|'mask', name: string, file: string, mime: string,
 *   width: number, height: number, sha256: string, origin: 'esb'|'sample',
 *   attribution?: string, rating?: number, sourceUrl?: string, tags?: string[]
 * }} ManifestEntry
 */

/** @returns {ManifestEntry[]} */
export function loadManifest(path) {
  if (!existsSync(path)) return [];
  const parsed = JSON.parse(readFileSync(path, 'utf8'));
  return Array.isArray(parsed) ? parsed : (parsed.entries ?? []);
}

/** Replaces the entry with the same id, otherwise appends. Returns a new array. */
export function upsert(entries, entry) {
  const i = entries.findIndex((e) => e.id === entry.id);
  if (i === -1) return [...entries, entry];
  const out = entries.slice();
  out[i] = entry;
  return out;
}

/**
 * Splits off gallery (`esb`) entries that are not among the `limits[kind]` best rated of their kind.
 * Samples are always kept.
 * @param {{ mask: number, pattern: number }} limits
 */
export function pruneGallery(entries, limits) {
  const top = new Set();
  for (const kind of ['mask', 'pattern']) {
    entries
      .filter((e) => e.origin === 'esb' && e.kind === kind)
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
      .slice(0, limits[kind])
      .forEach((e) => top.add(e));
  }
  const keep = (e) => e.origin !== 'esb' || top.has(e);
  return { kept: entries.filter(keep), removed: entries.filter((e) => !keep(e)) };
}

/** Deterministic version string derived from the entries' hashes. */
export function manifestVersion(entries) {
  const h = createHash('sha256');
  for (const e of [...entries].sort((a, b) => a.id.localeCompare(b.id))) h.update(`${e.id}:${e.sha256}\n`);
  return h.digest('hex').slice(0, 16);
}

export function saveManifest(path, entries) {
  const sorted = [...entries].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify({ version: manifestVersion(sorted), entries: sorted }, null, 2) + '\n');
}

export function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}
