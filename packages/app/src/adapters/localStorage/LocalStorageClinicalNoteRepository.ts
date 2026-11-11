import { ClinicalNote, ClinicalNoteRepository } from "@consientemente/core";
import { readRows, writeRows } from "./storage";

const TABLE = "clinical_notes";

type NoteRow = Omit<ClinicalNote, "date" | "createdAt" | "updatedAt"> & { date: string; createdAt: string; updatedAt: string };

export class LocalStorageClinicalNoteRepository implements ClinicalNoteRepository {
  async findById(id: string): Promise<ClinicalNote | null> {
    const row = readRows<NoteRow>(TABLE).find((r) => r.id === id);
    return row ? this.toDomain(row) : null;
  }

  async findByPatientId(patientId: string): Promise<ClinicalNote[]> {
    return readRows<NoteRow>(TABLE).filter((r) => r.patientId === patientId).map((r) => this.toDomain(r));
  }

  async save(note: ClinicalNote): Promise<void> {
    const rows = readRows<NoteRow>(TABLE);
    const row: NoteRow = {
      ...note,
      date: note.date.toISOString(),
      createdAt: note.createdAt.toISOString(),
      updatedAt: note.updatedAt.toISOString(),
    };
    const idx = rows.findIndex((r) => r.id === note.id);
    if (idx >= 0) rows[idx] = row;
    else rows.push(row);
    writeRows(TABLE, rows);
  }

  async delete(id: string): Promise<void> {
    writeRows(TABLE, readRows<NoteRow>(TABLE).filter((r) => r.id !== id));
  }

  private toDomain(row: NoteRow): ClinicalNote {
    return {
      ...row,
      sessionId: row.sessionId ?? null,
      date: new Date(row.date),
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    };
  }
}
