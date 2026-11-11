import { describe, it, expect } from "vitest";
import { ExportBackup } from "../backup/ExportBackup";
import { ImportBackup } from "../backup/ImportBackup";
import { validateBackupData, BACKUP_FORMAT } from "../backup/backupData";
import { BackupPort, BackupTables } from "../../domain/ports/BackupPort";

function memoryPort(initial: BackupTables): BackupPort & { tables: BackupTables } {
  const port = {
    tables: initial,
    dump: async () => JSON.parse(JSON.stringify(port.tables)),
    restore: async (t: BackupTables) => { port.tables = t; },
  };
  return port;
}

const sample = (): BackupTables => ({
  clinic_profile: [{ id: "clinic-1", clinicName: "Consultorio" }],
  patients: [{ id: "p1", name: "Ana", phone: "0981123456" }],
  sessions: [{ id: "s1", patientId: "p1", date: "2026-11-11T18:00:00.000Z" }],
  payments: [{ id: "pay1", patientId: "p1", date: "2026-11-11T18:00:00.000Z", amount: 150000 }],
  calendar_exceptions: [{ id: "e1", kind: "VACATION", startDate: "2027-01-05", endDate: "2027-01-20" }],
  clinical_notes: [{ id: "n1", patientId: "p1", date: "2026-11-11T18:00:00.000Z", content: "confidencial" }],
  session_types: [{ id: "t1", name: "Individual" }],
});

describe("backup", () => {
  it("round-trips all tables through JSON", async () => {
    const source = memoryPort(sample());
    const exported = await new ExportBackup(source).execute(new Date("2026-11-11T12:00:00Z"));
    expect(exported.format).toBe(BACKUP_FORMAT);
    expect(exported.exportedAt).toBe("2026-11-11T12:00:00.000Z");

    const target = memoryPort({ clinic_profile: [], patients: [], sessions: [], payments: [], calendar_exceptions: [], clinical_notes: [], session_types: [] });
    const counts = await new ImportBackup(target).execute(JSON.parse(JSON.stringify(exported)));
    expect(target.tables).toEqual(sample());
    expect(counts.patients).toBe(1);
  });

  it("rejects files that are not a valid backup and leaves data untouched", async () => {
    const target = memoryPort(sample());
    const importer = new ImportBackup(target);
    await expect(importer.execute({ hello: "world" })).rejects.toThrow("Invalid backup file");
    await expect(importer.execute({ format: BACKUP_FORMAT, version: 99, tables: {} })).rejects.toThrow("Unsupported backup version");
    const broken = { format: BACKUP_FORMAT, version: 1, exportedAt: "", tables: { ...sample(), sessions: [{ id: "s1" }] } };
    await expect(importer.execute(broken)).rejects.toThrow("sessions.patientId");
    expect(target.tables).toEqual(sample());
  });

  it("accepts version-1 backups made before clinical notes existed", () => {
    const { clinical_notes, session_types, ...older } = sample();
    const data = validateBackupData({ format: BACKUP_FORMAT, version: 1, exportedAt: "", tables: older });
    expect(data.tables.clinical_notes).toEqual([]);
    expect(data.tables.session_types).toEqual([]);
  });

  it("requires every table", () => {
    const { payments, ...rest } = sample();
    expect(() => validateBackupData({ format: BACKUP_FORMAT, version: 1, exportedAt: "", tables: rest })).toThrow("payments");
  });
});
