export const BACKUP_TABLES = [
  "clinic_profile",
  "patients",
  "sessions",
  "payments",
  "calendar_exceptions",
  "clinical_notes",
  "session_types",
] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];
export type BackupRow = Record<string, unknown>;
export type BackupTables = Record<BackupTable, BackupRow[]>;

/** Reads / replaces every stored row, as the platform stores them. */
export interface BackupPort {
  dump(): Promise<BackupTables>;
  /** Replaces ALL stored data with these rows. */
  restore(tables: BackupTables): Promise<void>;
}
