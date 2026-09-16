export type SqlValue = string | number | null | Uint8Array;

/**
 * Minimal synchronous SQL driver. Implemented by the sqlite-wasm worker in the browser and by
 * `node:sqlite` in tests so repositories run against real SQLite everywhere.
 */
export interface SqlDriver {
  run(sql: string, bind?: SqlValue[]): void;
  all<T = Record<string, SqlValue>>(sql: string, bind?: SqlValue[]): T[];
  transaction<T>(fn: () => T): T;
}
