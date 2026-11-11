import { CalendarException } from "../../domain/entities/CalendarException";
import { CalendarExceptionRepository } from "../../domain/ports/CalendarExceptionRepository";

export class ListCalendarExceptions {
  constructor(private readonly repo: CalendarExceptionRepository) {}

  async execute(): Promise<CalendarException[]> {
    const all = await this.repo.findAll();
    return all.sort((a, b) => a.startDate.localeCompare(b.startDate));
  }
}
