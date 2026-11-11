import { CalendarExceptionKind } from "../value-objects/CalendarExceptionKind";

/** A day or range of days that differs from the normal calendar. Dates are local "YYYY-MM-DD", inclusive. */
export interface CalendarException {
  id: string;
  kind: CalendarExceptionKind;
  startDate: string;
  endDate: string;
  note: string;
  createdAt: Date;
  updatedAt: Date;
}
