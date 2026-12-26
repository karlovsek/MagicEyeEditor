import { describe, expect, it } from 'vitest';
import { openTestDb } from '../nodeDriver';
import { migrate } from '../migrate';
import { AssetRepo, type AssetInput } from './assets';
import { ProjectsRepo } from './projects';

function repo(kind: 'masks' | 'patterns' = 'masks') {
  const db = openTestDb();
  migrate(db);
  return new AssetRepo(db, kind, () => 5);
}

function input(over: Partial<AssetInput> = {}): AssetInput {
  return {
    name: 'Sphere',
    width: 4,
    height: 2,
    mime: 'image/png',
    bytes: new Uint8Array([1, 2, 3]),
    thumb: null,
    source: 'sample',
    source_params: null,
    tags: 'shape,round',
    favourite: 0,
    origin: 'user',
    attribution: null,
    hash: 'h1',
    ...over,
  };
}

describe('AssetRepo', () => {
  it('inserts and gets back the full row including bytes', () => {
    const r = repo();
    const id = r.insert(input());
    expect(id).toMatch(/^msk_/);
    const got = r.get(id)!;
    expect(got.name).toBe('Sphere');
    expect(Array.from(got.bytes)).toEqual([1, 2, 3]);
    expect(got.created_at).toBe(5);
    expect(r.count()).toBe(1);
  });

  it('uses the pat_ prefix for patterns', () => {
    expect(repo('patterns').insert(input())).toMatch(/^pat_/);
  });

  it('list omits bytes and supports text, tag, favourite and origin filters', () => {
    const r = repo();
    r.insert(input({ name: 'Sphere', tags: 'shape', hash: 'a' }));
    r.insert(input({ name: 'Cat', tags: 'animal,pet', hash: 'b', favourite: 1 }));
    r.insert(input({ name: 'Dog', tags: 'animal', hash: 'c', origin: 'bundled' }));
    const all = r.list();
    expect(all).toHaveLength(3);
    expect('bytes' in all[0]).toBe(false);
    expect(r.list({ text: 'sph' }).map((x) => x.name)).toEqual(['Sphere']);
    expect(r.list({ text: 'pet' }).map((x) => x.name)).toEqual(['Cat']);
    expect(r.list({ tag: 'animal' }).map((x) => x.name).sort()).toEqual(['Cat', 'Dog']);
    expect(r.list({ favourite: true }).map((x) => x.name)).toEqual(['Cat']);
    expect(r.list({ origin: 'bundled' }).map((x) => x.name)).toEqual(['Dog']);
    expect(r.list({ limit: 2 })).toHaveLength(2);
  });

  it('finds by hash and rejects duplicate hashes', () => {
    const r = repo();
    const id = r.insert(input({ hash: 'dup' }));
    expect(r.findByHash('dup')).toBe(id);
    expect(r.findByHash('none')).toBeNull();
    expect(() => r.insert(input({ hash: 'dup' }))).toThrow();
  });

  it('updates fields and removes rows', () => {
    const r = repo();
    const id = r.insert(input());
    r.update(id, { name: 'Ball', tags: 'x', favourite: 1 });
    const got = r.get(id)!;
    expect(got.name).toBe('Ball');
    expect(got.tags).toBe('x');
    expect(got.favourite).toBe(1);
    r.remove(id);
    expect(r.get(id)).toBeNull();
  });

  it('inserts many rows at once, keeping their order', () => {
    const r = repo();
    const ids = r.insertMany(['c', 'a', 'b'].map((hash) => input({ hash, name: hash })));
    expect(ids.map((id) => r.get(id)!.name)).toEqual(['c', 'a', 'b']);
    // Newest first, as if they had been inserted one after another.
    expect(r.list().map((x) => x.name)).toEqual(['b', 'a', 'c']);
    expect(r.insertMany([])).toEqual([]);
  });

  it('stores none of the rows when one of them fails', () => {
    const r = repo();
    r.insert(input({ hash: 'x' }));
    expect(() => r.insertMany([input({ hash: 'y' }), input({ hash: 'x' })])).toThrow();
    expect(r.hashes()).toEqual(['x']);
  });

  it('lists the known hashes', () => {
    const r = repo();
    expect(r.hashes()).toEqual([]);
    r.insertMany([input({ hash: 'a' }), input({ hash: 'b' })]);
    expect(r.hashes().sort()).toEqual(['a', 'b']);
  });

  it.each(['masks', 'patterns'] as const)('removes retired bundled %s but keeps those in use', (kind) => {
    const db = openTestDb();
    migrate(db);
    let now = 1;
    const r = new AssetRepo(db, kind, () => now);
    const add = (hash: string, over: Partial<AssetInput> = {}) => r.insert(input({ hash, origin: 'bundled', ...over }));
    add('current');
    add('retired');
    add('own', { origin: 'user' });
    add('favourite', { favourite: 1 });
    const renamed = add('renamed');
    const used = add('used');
    new ProjectsRepo(db).save({
      name: 'p',
      mask_id: kind === 'masks' ? used : null,
      pattern_id: kind === 'patterns' ? used : null,
      params: '{}',
    });
    now = 2;
    r.update(renamed, { name: 'My name' });
    expect(r.removeRetired(['current'])).toBe(1);
    expect(r.hashes().sort()).toEqual(['current', 'favourite', 'own', 'renamed', 'used']);
  });

  it('lists distinct tags', () => {
    const r = repo();
    r.insert(input({ tags: 'a,b', hash: '1' }));
    r.insert(input({ tags: 'b, c', hash: '2' }));
    expect(r.tags()).toEqual(['a', 'b', 'c']);
  });
});
