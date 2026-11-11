import { BackupPort, BackupTable } from "../../domain/ports/BackupPort";
import { validateBackupData } from "./backupData";

export class ImportBackup {
  constructor(private readonly port: BackupPort) {}

  /** Validates and then replaces all data. Returns how many rows each table had. */
  async execute(raw: unknown): Promise<Record<BackupTable, number>> {
    const data = validateBackupData(raw);
    await this.port.restore(data.tables);
    const counts = {} as Record<BackupTable, number>;
    for (const [table, rows] of Object.entries(data.tables)) counts[table as BackupTable] = rows.length;
    return counts;
  }
}
