export const SCHEMA_VERSION = 1;

const ASSET_COLUMNS = `
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  mime TEXT NOT NULL,
  bytes BLOB NOT NULL,
  thumb BLOB,
  source TEXT NOT NULL,
  source_params TEXT,
  tags TEXT NOT NULL DEFAULT '',
  favourite INTEGER NOT NULL DEFAULT 0,
  origin TEXT NOT NULL DEFAULT 'user',
  attribution TEXT,
  hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL`;

/** Forward-only migrations, keyed by the version they produce. */
export const MIGRATIONS: Record<number, string[]> = {
  1: [
    'CREATE TABLE schema_version (version INTEGER NOT NULL)',
    'INSERT INTO schema_version (version) VALUES (0)',
    'CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
    `CREATE TABLE presets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      params TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL)`,
    `CREATE TABLE masks (${ASSET_COLUMNS})`,
    `CREATE TABLE patterns (${ASSET_COLUMNS})`,
    `CREATE TABLE projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      mask_id TEXT,
      pattern_id TEXT,
      params TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL)`,
    'CREATE INDEX masks_updated ON masks (updated_at DESC)',
    'CREATE INDEX patterns_updated ON patterns (updated_at DESC)',
  ],
};
