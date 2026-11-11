import { CalendarException } from "../entities/CalendarException";

export interface CalendarExceptionRepository {
  findAll(): Promise<CalendarException[]>;
  save(exception: CalendarException): Promise<void>;
  delete(id: string): Promise<void>;
}
