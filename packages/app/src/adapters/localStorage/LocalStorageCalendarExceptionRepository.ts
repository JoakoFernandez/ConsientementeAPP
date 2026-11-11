import { CalendarException, CalendarExceptionRepository } from "@consientemente/core";
import { readRows, writeRows } from "./storage";

const TABLE = "calendar_exceptions";

interface CalendarExceptionRow {
  id: string;
  kind: string;
  startDate: string;
  endDate: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export class LocalStorageCalendarExceptionRepository implements CalendarExceptionRepository {
  async findAll(): Promise<CalendarException[]> {
    return readRows<CalendarExceptionRow>(TABLE).map((r) => this.toDomain(r));
  }

  async save(exception: CalendarException): Promise<void> {
    const rows = readRows<CalendarExceptionRow>(TABLE);
    const idx = rows.findIndex((r) => r.id === exception.id);
    const row: CalendarExceptionRow = {
      id: exception.id,
      kind: exception.kind,
      startDate: exception.startDate,
      endDate: exception.endDate,
      note: exception.note,
      createdAt: exception.createdAt.toISOString(),
      updatedAt: exception.updatedAt.toISOString(),
    };
    if (idx >= 0) rows[idx] = row;
    else rows.push(row);
    writeRows(TABLE, rows);
  }

  async delete(id: string): Promise<void> {
    writeRows(TABLE, readRows<CalendarExceptionRow>(TABLE).filter((r) => r.id !== id));
  }

  private toDomain(row: CalendarExceptionRow): CalendarException {
    return {
      id: row.id,
      kind: row.kind as any,
      startDate: row.startDate,
      endDate: row.endDate,
      note: row.note,
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    };
  }
}
