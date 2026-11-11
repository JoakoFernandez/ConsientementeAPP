import { BackupPort } from "../../domain/ports/BackupPort";
import { BACKUP_FORMAT, BACKUP_VERSION, BackupData } from "./backupData";

export class ExportBackup {
  constructor(private readonly port: BackupPort) {}

  async execute(now: Date = new Date()): Promise<BackupData> {
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: now.toISOString(),
      tables: await this.port.dump(),
    };
  }
}
