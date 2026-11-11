import {
  WeekDay,
  getParaguayHolidays,
  NationalHoliday,
  fromDateKey,
  toDateKey,
  findExceptionsFor,
  CalendarException,
  CalendarExceptionKind,
} from "@consientemente/core";
import { getLanguage, t } from "../i18n";
import { formatDate } from "./date";
import { useCalendarExceptionStore } from "../stores/calendarExceptionStore";

// Holiday dates come from core (Ley 7544/2025 + known decrees); this file adds names and applies
// the professional's calendar exceptions (extra holidays, holidays marked as working days).

export interface HolidayInfo {
  date: Date;
  name: string;
}

function holidayName(h: NationalHoliday): string {
  const base = h.id === "DECREE_EXTRA" && h.label && getLanguage() === "es" ? h.label : t(`holiday.${h.id}`);
  if (!h.originalDateKey) return base;
  return `${base} (${t("holiday.moved", { date: formatDate(fromDateKey(h.originalDateKey)!) })})`;
}

function exceptions(): CalendarException[] {
  return useCalendarExceptionStore.getState().exceptions;
}

/** Built-in national holiday of that day, ignoring the professional's exceptions. */
export function getNationalHoliday(date: Date): HolidayInfo | null {
  const key = toDateKey(date);
  const h = getParaguayHolidays(date.getFullYear()).find((x) => x.dateKey === key);
  return h ? { date: fromDateKey(h.dateKey)!, name: holidayName(h) } : null;
}

/** Effective holiday of that day: built-in unless marked as working day, or an extra holiday. */
export function getHoliday(date: Date): HolidayInfo | null {
  const key = toDateKey(date);
  const extra = findExceptionsFor(key, exceptions(), CalendarExceptionKind.EXTRA_HOLIDAY)[0];
  if (extra) return { date: fromDateKey(key)!, name: extra.note || t("holiday.DECREE_EXTRA") };
  if (findExceptionsFor(key, exceptions(), CalendarExceptionKind.WORKING_DAY).length) return null;
  return getNationalHoliday(date);
}

export function getHolidays(year: number): HolidayInfo[] {
  const days = new Set(getParaguayHolidays(year).map((h) => h.dateKey));
  for (const e of exceptions()) {
    if (e.kind === CalendarExceptionKind.EXTRA_HOLIDAY && e.startDate.startsWith(`${year}-`)) days.add(e.startDate);
  }
  return [...days]
    .sort()
    .map((k) => getHoliday(fromDateKey(k)!))
    .filter((h): h is HolidayInfo => h !== null);
}

/** Vacation covering that day, if any. */
export function getVacation(date: Date): CalendarException | null {
  return findExceptionsFor(toDateKey(date), exceptions(), CalendarExceptionKind.VACATION)[0] ?? null;
}

/** Exception that marks this day as a working day despite a national holiday, if any. */
export function getWorkingDayOverride(date: Date): CalendarException | null {
  return findExceptionsFor(toDateKey(date), exceptions(), CalendarExceptionKind.WORKING_DAY)[0] ?? null;
}

/** Extra holiday added by the professional on that day, if any. */
export function getExtraHoliday(date: Date): CalendarException | null {
  return findExceptionsFor(toDateKey(date), exceptions(), CalendarExceptionKind.EXTRA_HOLIDAY)[0] ?? null;
}

export function getHolidaysForRange(from: Date, to: Date): Record<string, string> {
  const result: Record<string, string> = {};
  for (let y = from.getFullYear(); y <= to.getFullYear(); y++) {
    for (const h of getHolidays(y)) {
      if (h.date >= from && h.date <= to) result[toDateKey(h.date)] = h.name;
    }
  }
  return result;
}

export function getWeekDay(date: Date): WeekDay {
  const map: WeekDay[] = [
    WeekDay.SUNDAY,
    WeekDay.MONDAY,
    WeekDay.TUESDAY,
    WeekDay.WEDNESDAY,
    WeekDay.THURSDAY,
    WeekDay.FRIDAY,
    WeekDay.SATURDAY,
  ];
  return map[date.getDay()];
}
