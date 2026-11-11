import { SessionType, SessionTypeRepository } from "@consientemente/core";
import { getDatabase } from "./database";

export class SqliteSessionTypeRepository implements SessionTypeRepository {
  async findAll(): Promise<SessionType[]> {
    const db = await getDatabase();
    const rows: any[] = await db.getAllAsync("SELECT * FROM session_types");
    return rows.map((r) => this.toDomain(r));
  }

  async findById(id: string): Promise<SessionType | null> {
    const db = await getDatabase();
    const row: any = await db.getFirstAsync("SELECT * FROM session_types WHERE id = ?", id);
    return row ? this.toDomain(row) : null;
  }

  async save(type: SessionType): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `INSERT INTO session_types (id, name, duration, fee, isOnline, isActive, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, duration = excluded.duration, fee = excluded.fee,
         isOnline = excluded.isOnline, isActive = excluded.isActive, updatedAt = excluded.updatedAt`,
      type.id, type.name, type.duration, type.fee, type.isOnline ? 1 : 0, type.isActive ? 1 : 0,
      type.createdAt.toISOString(), type.updatedAt.toISOString()
    );
  }

  private toDomain(row: any): SessionType {
    return {
      id: row.id,
      name: row.name,
      duration: row.duration,
      fee: row.fee,
      isOnline: Boolean(row.isOnline),
      isActive: Boolean(row.isActive),
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    };
  }
}
