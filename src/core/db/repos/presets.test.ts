import { describe, expect, it } from 'vitest';
import { openTestDb } from '../nodeDriver';
import { migrate } from '../migrate';
import { PresetsRepo } from './presets';

function repo() {
  const db = openTestDb();
  migrate(db);
  return new PresetsRepo(db, () => 1000);
}

describe('PresetsRepo', () => {
  it('saves, lists and removes presets', () => {
    const p = repo();
    const a = p.save('Print', { dpi: 150 });
    const b = p.save('Screen', { dpi: 72 });
    expect(a.id).toMatch(/^pre_[0-9a-f]{16}$/);
    expect(p.list().map((r) => r.name)).toEqual(['Print', 'Screen']);
    expect(JSON.parse(b.params)).toEqual({ dpi: 72 });
    p.remove(a.id);
    expect(p.list().map((r) => r.name)).toEqual(['Screen']);
  });

  it('re-saving with an id updates in place and bumps updated_at', () => {
    let now = 1000;
    const db = openTestDb();
    migrate(db);
    const p = new PresetsRepo(db, () => now);
    const a = p.save('Print', { dpi: 150 });
    now = 2000;
    const a2 = p.save('Print v2', { dpi: 200 }, a.id);
    expect(a2.id).toBe(a.id);
    expect(a2.created_at).toBe(1000);
    expect(a2.updated_at).toBe(2000);
    expect(p.list()).toHaveLength(1);
    expect(p.list()[0].name).toBe('Print v2');
  });
});
