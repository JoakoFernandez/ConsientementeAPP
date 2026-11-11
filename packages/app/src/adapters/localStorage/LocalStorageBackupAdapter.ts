import { BACKUP_TABLES, BackupPort, BackupRow, BackupTables } from "@consientemente/core";
import { readRows, writeRows } from "./storage";

export class LocalStorageBackupAdapter implements BackupPort {
  async dump(): Promise<BackupTables> {
    const tables = {} as BackupTables;
    for (const table of BACKUP_TABLES) tables[table] = readRows<BackupRow>(table);
    return tables;
  }

  async restore(tables: BackupTables): Promise<void> {
    for (const table of BACKUP_TABLES) writeRows(table, tables[table]);
  }
}
