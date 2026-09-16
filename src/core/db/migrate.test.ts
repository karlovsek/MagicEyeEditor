import { describe, expect, it } from 'vitest';
import { openTestDb } from './nodeDriver';
import { migrate, currentVersion } from './migrate';
import { SCHEMA_VERSION } from './schema';

describe('migrate', () => {
  it('brings an empty database to the current schema version', () => {
    const db = openTestDb();
    expect(currentVersion(db)).toBe(0);
    const r = migrate(db);
    expect(r).toEqual({ from: 0, to: SCHEMA_VERSION });
    expect(currentVersion(db)).toBe(SCHEMA_VERSION);
    const tables = db
      .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .map((r) => r.name);
    expect(tables).toEqual(expect.arrayContaining(['settings', 'presets', 'masks', 'patterns', 'projects', 'schema_version']));
  });

  it('is a no-op when already current', () => {
    const db = openTestDb();
    migrate(db);
    expect(migrate(db)).toEqual({ from: SCHEMA_VERSION, to: SCHEMA_VERSION });
  });
});
