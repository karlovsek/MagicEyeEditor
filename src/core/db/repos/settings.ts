import type { SqlDriver } from '../driver';

export class SettingsRepo {
  constructor(private readonly db: SqlDriver) {}

  get<T>(key: string, fallback: T): T {
    const rows = this.db.all<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
    if (rows.length === 0) return fallback;
    try {
      return JSON.parse(rows[0].value) as T;
    } catch {
      return fallback;
    }
  }

  set(key: string, value: unknown): void {
    this.db.run(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, JSON.stringify(value)],
    );
  }

  remove(key: string): void {
    this.db.run('DELETE FROM settings WHERE key = ?', [key]);
  }

  all(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const row of this.db.all<{ key: string; value: string }>('SELECT key, value FROM settings ORDER BY key')) {
      try {
        out[row.key] = JSON.parse(row.value);
      } catch {
        out[row.key] = row.value;
      }
    }
    return out;
  }
}
