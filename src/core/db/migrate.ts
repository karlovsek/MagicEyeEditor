import type { SqlDriver } from './driver';
import { MIGRATIONS, SCHEMA_VERSION } from './schema';

export function currentVersion(db: SqlDriver): number {
  const tables = db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_version'",
  );
  if (tables.length === 0) return 0;
  const rows = db.all<{ version: number }>('SELECT version FROM schema_version LIMIT 1');
  return rows.length ? Number(rows[0].version) : 0;
}

export function migrate(db: SqlDriver): { from: number; to: number } {
  const from = currentVersion(db);
  if (from >= SCHEMA_VERSION) return { from, to: from };
  db.transaction(() => {
    for (let v = from + 1; v <= SCHEMA_VERSION; v++) {
      const statements = MIGRATIONS[v];
      if (!statements) throw new Error(`Missing migration for schema version ${v}`);
      for (const sql of statements) db.run(sql);
      db.run('UPDATE schema_version SET version = ?', [v]);
    }
  });
  return { from, to: SCHEMA_VERSION };
}
