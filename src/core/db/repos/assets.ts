import type { SqlDriver, SqlValue } from '../driver';
import { newId } from '../ids';

export type AssetKind = 'masks' | 'patterns';
export type AssetOrigin = 'user' | 'bundled' | 'imported';

export interface AssetRow {
  id: string;
  name: string;
  width: number;
  height: number;
  mime: string;
  bytes: Uint8Array;
  thumb: Uint8Array | null;
  /** Producer that made it: sample | text | draw | obj | depth | import | esb | … */
  source: string;
  /** JSON of producer parameters, when reproducible. */
  source_params: string | null;
  /** Comma-separated tags. */
  tags: string;
  favourite: number;
  origin: AssetOrigin;
  attribution: string | null;
  /** sha256 hex of `bytes`; unique per table. */
  hash: string;
  created_at: number;
  updated_at: number;
}

export type AssetSummary = Omit<AssetRow, 'bytes'>;
export type AssetInput = Omit<AssetRow, 'id' | 'created_at' | 'updated_at'> & { id?: string };
export type AssetPatch = Partial<
  Pick<AssetRow, 'name' | 'tags' | 'favourite' | 'bytes' | 'thumb' | 'width' | 'height' | 'hash' | 'source' | 'source_params' | 'mime'>
>;

export interface AssetQuery {
  text?: string;
  tag?: string;
  favourite?: boolean;
  origin?: AssetOrigin;
  limit?: number;
  offset?: number;
}

const SUMMARY_COLUMNS =
  'id, name, width, height, mime, thumb, source, source_params, tags, favourite, origin, attribution, hash, created_at, updated_at';

const PATCHABLE: (keyof AssetPatch)[] = [
  'name',
  'tags',
  'favourite',
  'bytes',
  'thumb',
  'width',
  'height',
  'hash',
  'source',
  'source_params',
  'mime',
];

export class AssetRepo {
  private readonly table: AssetKind;

  constructor(
    private readonly db: SqlDriver,
    kind: AssetKind,
    private readonly now: () => number = () => Date.now(),
  ) {
    this.table = kind;
  }

  private idPrefix(): 'msk' | 'pat' {
    return this.table === 'masks' ? 'msk' : 'pat';
  }

  list(q: AssetQuery = {}): AssetSummary[] {
    const where: string[] = [];
    const bind: SqlValue[] = [];
    if (q.text) {
      where.push('(name LIKE ? OR tags LIKE ?)');
      const like = `%${q.text}%`;
      bind.push(like, like);
    }
    if (q.tag) {
      where.push("(',' || REPLACE(tags, ' ', '') || ',') LIKE ?");
      bind.push(`%,${q.tag.trim()},%`);
    }
    if (q.favourite) where.push('favourite = 1');
    if (q.origin) {
      where.push('origin = ?');
      bind.push(q.origin);
    }
    let sql = `SELECT ${SUMMARY_COLUMNS} FROM ${this.table}`;
    if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
    sql += ' ORDER BY updated_at DESC, name COLLATE NOCASE';
    if (q.limit !== undefined) {
      sql += ' LIMIT ?';
      bind.push(q.limit);
      if (q.offset) {
        sql += ' OFFSET ?';
        bind.push(q.offset);
      }
    }
    return this.db.all<AssetSummary>(sql, bind);
  }

  get(id: string): AssetRow | null {
    return this.db.all<AssetRow>(`SELECT * FROM ${this.table} WHERE id = ?`, [id])[0] ?? null;
  }

  findByHash(hash: string): string | null {
    return this.db.all<{ id: string }>(`SELECT id FROM ${this.table} WHERE hash = ?`, [hash])[0]?.id ?? null;
  }

  count(): number {
    return Number(this.db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${this.table}`)[0].n);
  }

  /** Every content hash in the table. */
  hashes(): string[] {
    return this.db.all<{ hash: string }>(`SELECT hash FROM ${this.table}`).map((r) => r.hash);
  }

  /** Stores all rows in one transaction, or none if one fails. Returns the new ids in order. */
  insertMany(rows: AssetInput[]): string[] {
    // One millisecond apart, ending now, so lists sorted by time keep the order of `rows`.
    const first = this.now() - (rows.length - 1);
    return this.db.transaction(() => rows.map((a, i) => this.insert(a, first + i)));
  }

  /** Returns the id of the new row. */
  insert(a: AssetInput, t = this.now()): string {
    const id = a.id ?? newId(this.idPrefix());
    this.db.run(
      `INSERT INTO ${this.table} (id, name, width, height, mime, bytes, thumb, source, source_params, tags, favourite, origin, attribution, hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        a.name,
        a.width,
        a.height,
        a.mime,
        a.bytes,
        a.thumb,
        a.source,
        a.source_params,
        a.tags,
        a.favourite,
        a.origin,
        a.attribution,
        a.hash,
        t,
        t,
      ],
    );
    return id;
  }

  update(id: string, patch: AssetPatch): void {
    const sets: string[] = [];
    const bind: SqlValue[] = [];
    for (const key of PATCHABLE) {
      if (patch[key] !== undefined) {
        sets.push(`${key} = ?`);
        bind.push(patch[key] as SqlValue);
      }
    }
    sets.push('updated_at = ?');
    bind.push(this.now(), id);
    this.db.run(`UPDATE ${this.table} SET ${sets.join(', ')} WHERE id = ?`, bind);
  }

  remove(id: string): void {
    this.db.run(`DELETE FROM ${this.table} WHERE id = ?`, [id]);
  }

  /**
   * Removes bundled assets whose hash is not in `current`, except those the user has touched
   * (favourite, renamed or otherwise edited) or uses in a project. Returns how many were removed.
   */
  removeRetired(current: string[]): number {
    const before = this.count();
    const projectColumn = this.table === 'masks' ? 'mask_id' : 'pattern_id';
    this.db.run(
      `DELETE FROM ${this.table}
       WHERE origin = 'bundled' AND favourite = 0 AND updated_at = created_at
         AND hash NOT IN (SELECT value FROM json_each(?))
         AND NOT EXISTS (SELECT 1 FROM projects WHERE projects.${projectColumn} = ${this.table}.id)`,
      [JSON.stringify(current)],
    );
    return before - this.count();
  }

  /** Distinct, sorted tags across all rows. */
  tags(): string[] {
    const set = new Set<string>();
    for (const row of this.db.all<{ tags: string }>(`SELECT tags FROM ${this.table} WHERE tags <> ''`)) {
      for (const t of row.tags.split(',')) {
        const trimmed = t.trim();
        if (trimmed) set.add(trimmed);
      }
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }
}
