import { describe, it, expect, vi } from "vitest";
import { AddCalendarException } from "../calendar/AddCalendarException";
import { DeleteCalendarException } from "../calendar/DeleteCalendarException";
import { ListCalendarExceptions } from "../calendar/ListCalendarExceptions";
import { CalendarException } from "../../domain/entities/CalendarException";
import { CalendarExceptionRepository } from "../../domain/ports/CalendarExceptionRepository";
import { CalendarExceptionKind } from "../../domain/value-objects/CalendarExceptionKind";
import { findExceptionsFor } from "../../domain/services/calendarExceptions";

function createMockRepo(): CalendarExceptionRepository {
  const items = new Map<string, CalendarException>();
  return {
    findAll: vi.fn(async () => Array.from(items.values())),
    save: vi.fn(async (e: CalendarException) => { items.set(e.id, e); }),
    delete: vi.fn(async (id: string) => { items.delete(id); }),
  };
}

describe("AddCalendarException", () => {
  it("adds a vacation range and finds it by day", async () => {
    const repo = createMockRepo();
    const vac = await new AddCalendarException(repo).execute({
      kind: CalendarExceptionKind.VACATION, startDate: "2027-01-05", endDate: "2027-01-20", note: " Verano ",
    });
    expect(vac.note).toBe("Verano");
    const all = await new ListCalendarExceptions(repo).execute();
    expect(findExceptionsFor("2027-01-05", all)).toHaveLength(1);
    expect(findExceptionsFor("2027-01-20", all, CalendarExceptionKind.VACATION)).toHaveLength(1);
    expect(findExceptionsFor("2027-01-21", all)).toHaveLength(0);
    expect(findExceptionsFor("2027-01-10", all, CalendarExceptionKind.EXTRA_HOLIDAY)).toHaveLength(0);
  });

  it("rejects invalid or reversed dates and ranges that are too long", async () => {
    const add = new AddCalendarException(createMockRepo());
    const vacation = CalendarExceptionKind.VACATION;
    await expect(add.execute({ kind: vacation, startDate: "2027-02-30", endDate: "2027-03-01" })).rejects.toThrow("Invalid date");
    await expect(add.execute({ kind: vacation, startDate: "2027-03-02", endDate: "2027-03-01" })).rejects.toThrow("after end");
    await expect(add.execute({ kind: vacation, startDate: "2027-01-01", endDate: "2027-12-31" })).rejects.toThrow("too long");
  });

  it("only allows single days for holiday changes", async () => {
    const add = new AddCalendarException(createMockRepo());
    await expect(
      add.execute({ kind: CalendarExceptionKind.EXTRA_HOLIDAY, startDate: "2027-01-02", endDate: "2027-01-03" }),
    ).rejects.toThrow("single day");
    const ok = await add.execute({ kind: CalendarExceptionKind.WORKING_DAY, startDate: "2027-03-01", endDate: "2027-03-01" });
    expect(ok.kind).toBe(CalendarExceptionKind.WORKING_DAY);
  });
});

describe("DeleteCalendarException", () => {
  it("removes it", async () => {
    const repo = createMockRepo();
    const e = await new AddCalendarException(repo).execute({
      kind: CalendarExceptionKind.VACATION, startDate: "2027-01-05", endDate: "2027-01-06",
    });
    await new DeleteCalendarException(repo).execute(e.id);
    expect(await new ListCalendarExceptions(repo).execute()).toHaveLength(0);
  });
});
