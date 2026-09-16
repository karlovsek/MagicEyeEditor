import { describe, expect, it } from 'vitest';
import { openTestDb } from '../nodeDriver';
import { migrate } from '../migrate';
import { ProjectsRepo } from './projects';

describe('ProjectsRepo', () => {
  it('saves, lists (newest first), updates and removes projects', () => {
    let now = 10;
    const db = openTestDb();
    migrate(db);
    const p = new ProjectsRepo(db, () => now);
    const a = p.save({ name: 'First', mask_id: 'msk_1', pattern_id: null, params: '{}' });
    now = 20;
    const b = p.save({ name: 'Second', mask_id: null, pattern_id: 'pat_1', params: '{"a":1}' });
    expect(p.list().map((r) => r.name)).toEqual(['Second', 'First']);
    now = 30;
    p.save({ id: a.id, name: 'First renamed', mask_id: 'msk_2', pattern_id: null, params: '{}' });
    const got = p.get(a.id)!;
    expect(got.name).toBe('First renamed');
    expect(got.created_at).toBe(10);
    expect(got.updated_at).toBe(30);
    p.remove(b.id);
    expect(p.list()).toHaveLength(1);
  });
});
