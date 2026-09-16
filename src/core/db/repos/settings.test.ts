import { describe, expect, it } from 'vitest';
import { openTestDb } from '../nodeDriver';
import { migrate } from '../migrate';
import { SettingsRepo } from './settings';

function repo() {
  const db = openTestDb();
  migrate(db);
  return new SettingsRepo(db);
}

describe('SettingsRepo', () => {
  it('returns the fallback for unknown keys', () => {
    expect(repo().get('nope', 42)).toBe(42);
  });

  it('round-trips JSON values and overwrites on set', () => {
    const s = repo();
    s.set('a', { x: 1, y: [1, 2] });
    expect(s.get('a', null)).toEqual({ x: 1, y: [1, 2] });
    s.set('a', 'str');
    expect(s.get('a', null)).toBe('str');
  });

  it('lists all settings', () => {
    const s = repo();
    s.set('a', 1);
    s.set('b', true);
    expect(s.all()).toEqual({ a: 1, b: true });
  });

  it('removes a key', () => {
    const s = repo();
    s.set('a', 1);
    s.remove('a');
    expect(s.get('a', 'gone')).toBe('gone');
  });
});
