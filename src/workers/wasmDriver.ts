import type { SqlDriver, SqlValue } from '@/core/db/driver';

/** The subset of the sqlite-wasm `oo1.DB` API we rely on. */
export interface OoDb {
  pointer: number | undefined;
  exec(opts: {
    sql: string;
    bind?: SqlValue[];
    rowMode?: 'object' | 'array';
    returnValue?: 'resultRows' | 'this';
  }): unknown;
  transaction<T>(fn: (db: OoDb) => T): T;
  close(): void;
}

export class WasmSqlDriver implements SqlDriver {
  constructor(
    readonly db: OoDb,
    private readonly onWrite?: () => void,
  ) {}

  run(sql: string, bind: SqlValue[] = []): void {
    this.db.exec({ sql, bind: bind.length ? bind : undefined });
    this.onWrite?.();
  }

  all<T = Record<string, SqlValue>>(sql: string, bind: SqlValue[] = []): T[] {
    return this.db.exec({
      sql,
      bind: bind.length ? bind : undefined,
      rowMode: 'object',
      returnValue: 'resultRows',
    }) as T[];
  }

  transaction<T>(fn: () => T): T {
    return this.db.transaction(() => fn());
  }
}
