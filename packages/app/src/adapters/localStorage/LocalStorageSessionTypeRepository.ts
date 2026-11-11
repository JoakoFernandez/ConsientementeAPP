import { SessionType, SessionTypeRepository } from "@consientemente/core";
import { readRows, writeRows } from "./storage";

const TABLE = "session_types";

type TypeRow = Omit<SessionType, "createdAt" | "updatedAt"> & { createdAt: string; updatedAt: string };

export class LocalStorageSessionTypeRepository implements SessionTypeRepository {
  async findAll(): Promise<SessionType[]> {
    return readRows<TypeRow>(TABLE).map((r) => this.toDomain(r));
  }

  async findById(id: string): Promise<SessionType | null> {
    const row = readRows<TypeRow>(TABLE).find((r) => r.id === id);
    return row ? this.toDomain(row) : null;
  }

  async save(type: SessionType): Promise<void> {
    const rows = readRows<TypeRow>(TABLE);
    const row: TypeRow = { ...type, createdAt: type.createdAt.toISOString(), updatedAt: type.updatedAt.toISOString() };
    const idx = rows.findIndex((r) => r.id === type.id);
    if (idx >= 0) rows[idx] = row;
    else rows.push(row);
    writeRows(TABLE, rows);
  }

  private toDomain(row: TypeRow): SessionType {
    return { ...row, createdAt: new Date(row.createdAt), updatedAt: new Date(row.updatedAt) };
  }
}
