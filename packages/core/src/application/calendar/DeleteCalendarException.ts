import { CalendarExceptionRepository } from "../../domain/ports/CalendarExceptionRepository";

export class DeleteCalendarException {
  constructor(private readonly repo: CalendarExceptionRepository) {}

  async execute(id: string): Promise<void> {
    await this.repo.delete(id);
  }
}
