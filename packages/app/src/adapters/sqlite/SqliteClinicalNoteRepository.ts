import { ClinicalNote, ClinicalNoteRepository } from "@consientemente/core";
import { getDatabase } from "./database";

export class SqliteClinicalNoteRepository implements ClinicalNoteRepository {
  async findById(id: string): Promise<ClinicalNote | null> {
    const db = await getDatabase();
    const row: any = await db.getFirstAsync("SELECT * FROM clinical_notes WHERE id = ?", id);
    return row ? this.toDomain(row) : null;
  }

  async findByPatientId(patientId: string): Promise<ClinicalNote[]> {
    const db = await getDatabase();
    const rows: any[] = await db.getAllAsync("SELECT * FROM clinical_notes WHERE patientId = ?", patientId);
    return rows.map((r) => this.toDomain(r));
  }

  async save(note: ClinicalNote): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `INSERT INTO clinical_notes (id, patientId, sessionId, date, template, content, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         sessionId = excluded.sessionId, date = excluded.date, template = excluded.template,
         content = excluded.content, updatedAt = excluded.updatedAt`,
      note.id, note.patientId, note.sessionId, note.date.toISOString(), note.template, note.content,
      note.createdAt.toISOString(), note.updatedAt.toISOString()
    );
  }

  async delete(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync("DELETE FROM clinical_notes WHERE id = ?", id);
  }

  private toDomain(row: any): ClinicalNote {
    return {
      id: row.id,
      patientId: row.patientId,
      sessionId: row.sessionId ?? null,
      date: new Date(row.date),
      template: row.template,
      content: row.content,
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    };
  }
}
