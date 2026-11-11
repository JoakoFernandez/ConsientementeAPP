import { CalendarException } from "../../domain/entities/CalendarException";
import { CalendarExceptionRepository } from "../../domain/ports/CalendarExceptionRepository";
import { CalendarExceptionKind } from "../../domain/value-objects/CalendarExceptionKind";
import { eachDateKey, isDateKey } from "../../domain/services/dateKey";
import { newId } from "../../utils/uuid";

export const MAX_EXCEPTION_DAYS = 120;

export class AddCalendarException {
  constructor(private readonly repo: CalendarExceptionRepository) {}

  async execute(input: AddCalendarExceptionInput): Promise<CalendarException> {
    if (!isDateKey(input.startDate) || !isDateKey(input.endDate)) throw new Error("Invalid date");
    if (input.startDate > input.endDate) throw new Error("Start date is after end date");
    if (eachDateKey(input.startDate, input.endDate).length > MAX_EXCEPTION_DAYS) throw new Error("Range too long");
    if (input.kind !== CalendarExceptionKind.VACATION && input.startDate !== input.endDate) {
      throw new Error("Holiday changes apply to a single day");
    }

    const now = new Date();
    const exception: CalendarException = {
      id: newId(),
      kind: input.kind,
      startDate: input.startDate,
      endDate: input.endDate,
      note: (input.note ?? "").trim(),
      createdAt: now,
      updatedAt: now,
    };
    await this.repo.save(exception);
    return exception;
  }
}

export interface AddCalendarExceptionInput {
  kind: CalendarExceptionKind;
  startDate: string;
  endDate: string;
  note?: string;
}
