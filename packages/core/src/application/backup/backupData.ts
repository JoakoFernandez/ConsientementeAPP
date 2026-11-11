import { BACKUP_TABLES, BackupTables } from "../../domain/ports/BackupPort";

export const BACKUP_FORMAT = "consientemente-backup";
export const BACKUP_VERSION = 1;

/** Tables added after version 1 shipped; older backup files simply do not have them. */
const OPTIONAL_TABLES: (keyof BackupTables)[] = ["clinical_notes", "session_types"];

export interface BackupData {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  tables: BackupTables;
}

const ROW_REQUIREMENTS: Partial<Record<keyof BackupTables, string[]>> = {
  clinic_profile: ["id", "clinicName"],
  patients: ["id", "name"],
  sessions: ["id", "patientId", "date"],
  payments: ["id", "patientId", "date"],
  calendar_exceptions: ["id", "kind", "startDate", "endDate"],
  clinical_notes: ["id", "patientId", "date"],
  session_types: ["id", "name"],
};

/** Checks the structure of a decrypted backup; throws with a short reason if it is not usable. */
export function validateBackupData(value: unknown): BackupData {
  const data = value as BackupData;
  if (!data || typeof data !== "object" || data.format !== BACKUP_FORMAT) throw new Error("Invalid backup file");
  if (data.version !== BACKUP_VERSION) throw new Error("Unsupported backup version");
  if (!data.tables || typeof data.tables !== "object") throw new Error("Invalid backup file");
  for (const table of OPTIONAL_TABLES) data.tables[table] ??= [];
  for (const table of BACKUP_TABLES) {
    const rows = data.tables[table];
    if (!Array.isArray(rows)) throw new Error(`Invalid backup file: ${table}`);
    for (const row of rows) {
      if (!row || typeof row !== "object") throw new Error(`Invalid backup file: ${table}`);
      for (const field of ROW_REQUIREMENTS[table] ?? []) {
        if (typeof (row as Record<string, unknown>)[field] !== "string") throw new Error(`Invalid backup file: ${table}.${field}`);
      }
    }
  }
  return data;
}
