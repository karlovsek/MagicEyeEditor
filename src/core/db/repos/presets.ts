import type { SqlDriver } from '../driver';
import { newId } from '../ids';

export interface PresetRow {
  id: string;
  name: string;
  /** JSON-encoded partial StereogramParams. */
  params: string;
  created_at: number;
  updated_at: number;
}

export class PresetsRepo {
  constructor(
    private readonly db: SqlDriver,
    private readonly now: () => number = () => Date.now(),
  ) {}

  list(): PresetRow[] {
    return this.db.all<PresetRow>('SELECT * FROM presets ORDER BY name COLLATE NOCASE');
  }

  get(id: string): PresetRow | null {
    return this.db.all<PresetRow>('SELECT * FROM presets WHERE id = ?', [id])[0] ?? null;
  }

  save(name: string, params: object, id?: string): PresetRow {
    const t = this.now();
    const json = JSON.stringify(params);
    if (id && this.get(id)) {
      this.db.run('UPDATE presets SET name = ?, params = ?, updated_at = ? WHERE id = ?', [name, json, t, id]);
      return this.get(id)!;
    }
    const newIdValue = id ?? newId('pre');
    this.db.run('INSERT INTO presets (id, name, params, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', [
      newIdValue,
      name,
      json,
      t,
      t,
    ]);
    return this.get(newIdValue)!;
  }

  remove(id: string): void {
    this.db.run('DELETE FROM presets WHERE id = ?', [id]);
  }
}
