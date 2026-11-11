import { CalendarException, CalendarExceptionRepository } from "@consientemente/core";
import { getDatabase } from "./database";

export class SqliteCalendarExceptionRepository implements CalendarExceptionRepository {
  async findAll(): Promise<CalendarException[]> {
    const db = await getDatabase();
    const rows: any[] = await db.getAllAsync("SELECT * FROM calendar_exceptions");
    return rows.map((r) => this.toDomain(r));
  }

  async save(exception: CalendarException): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `INSERT INTO calendar_exceptions (id, kind, startDate, endDate, note, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         kind = excluded.kind,
         startDate = excluded.startDate,
         endDate = excluded.endDate,
         note = excluded.note,
         updatedAt = excluded.updatedAt`,
      exception.id,
      exception.kind,
      exception.startDate,
      exception.endDate,
      exception.note,
      exception.createdAt.toISOString(),
      exception.updatedAt.toISOString()
    );
  }

  async delete(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync("DELETE FROM calendar_exceptions WHERE id=?", id);
  }

  private toDomain(row: any): CalendarException {
    return {
      id: row.id,
      kind: row.kind,
      startDate: row.startDate,
      endDate: row.endDate,
      note: row.note ?? "",
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    };
  }
}
