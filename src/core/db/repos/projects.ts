import type { SqlDriver } from '../driver';
import { newId } from '../ids';

export interface ProjectRow {
  id: string;
  name: string;
  mask_id: string | null;
  pattern_id: string | null;
  /** JSON-encoded StereogramParams. */
  params: string;
  created_at: number;
  updated_at: number;
}

export type ProjectInput = Omit<ProjectRow, 'id' | 'created_at' | 'updated_at'> & { id?: string };

export class ProjectsRepo {
  constructor(
    private readonly db: SqlDriver,
    private readonly now: () => number = () => Date.now(),
  ) {}

  list(): ProjectRow[] {
    return this.db.all<ProjectRow>('SELECT * FROM projects ORDER BY updated_at DESC');
  }

  get(id: string): ProjectRow | null {
    return this.db.all<ProjectRow>('SELECT * FROM projects WHERE id = ?', [id])[0] ?? null;
  }

  save(p: ProjectInput): ProjectRow {
    const t = this.now();
    if (p.id && this.get(p.id)) {
      this.db.run('UPDATE projects SET name = ?, mask_id = ?, pattern_id = ?, params = ?, updated_at = ? WHERE id = ?', [
        p.name,
        p.mask_id,
        p.pattern_id,
        p.params,
        t,
        p.id,
      ]);
      return this.get(p.id)!;
    }
    const id = p.id ?? newId('prj');
    this.db.run(
      'INSERT INTO projects (id, name, mask_id, pattern_id, params, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, p.name, p.mask_id, p.pattern_id, p.params, t, t],
    );
    return this.get(id)!;
  }

  remove(id: string): void {
    this.db.run('DELETE FROM projects WHERE id = ?', [id]);
  }
}
