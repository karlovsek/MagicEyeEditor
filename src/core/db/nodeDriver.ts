// Test-only driver backed by Node's built-in SQLite. Never imported by browser code.
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { SqlDriver, SqlValue } from './driver';

export class NodeSqlDriver implements SqlDriver {
  constructor(private readonly db: DatabaseSync) {}

  run(sql: string, bind: SqlValue[] = []): void {
    this.db.prepare(sql).run(...(bind as SQLInputValue[]));
  }

  all<T = Record<string, SqlValue>>(sql: string, bind: SqlValue[] = []): T[] {
    return this.db.prepare(sql).all(...(bind as SQLInputValue[])) as T[];
  }

  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
}

export function openTestDb(): NodeSqlDriver {
  return new NodeSqlDriver(new DatabaseSync(':memory:'));
}
