// Rows of every table go through the encrypted vault (see vault.ts): reads come from the
// in-memory decrypted cache and writes are encrypted before reaching localStorage.
// Nothing is readable or writable until the vault is unlocked.
import { readTable, writeTable, flush } from "./vault";

export function readRows<T>(table: string): T[] {
  return readTable(table) as T[];
}

export function writeRows<T>(table: string, rows: T[]): void {
  writeTable(table, rows);
}

/** Waits until all writes are encrypted and stored (call before reloading the page). */
export const flushStorage = flush;
