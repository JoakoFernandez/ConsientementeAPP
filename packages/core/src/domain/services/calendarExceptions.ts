import { CalendarException } from "../entities/CalendarException";
import { CalendarExceptionKind } from "../value-objects/CalendarExceptionKind";

/** Exceptions of `kind` that cover the day `dateKey` ("YYYY-MM-DD"). */
export function findExceptionsFor(
  dateKey: string,
  exceptions: CalendarException[],
  kind?: CalendarExceptionKind,
): CalendarException[] {
  return exceptions.filter(
    (e) => (!kind || e.kind === kind) && e.startDate <= dateKey && dateKey <= e.endDate,
  );
}
