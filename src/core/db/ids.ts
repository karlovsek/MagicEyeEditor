export type IdPrefix = 'msk' | 'pat' | 'prj' | 'pre';

/** `prefix_` + 16 random hex characters. */
export function newId(prefix: IdPrefix): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  let hex = '';
  for (const b of bytes) hex += b.toString(16).padStart(2, '0');
  return `${prefix}_${hex}`;
}
