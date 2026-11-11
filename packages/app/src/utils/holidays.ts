import { WeekDay, getParaguayHolidays, NationalHoliday, fromDateKey, toDateKey } from "@consientemente/core";
import { getLanguage, t } from "../i18n";
import { formatDate } from "./date";

// Holiday dates come from core (Ley 7544/2025 + known decrees); this file only adds names.

export interface HolidayInfo {
  date: Date;
  name: string;
}

function holidayName(h: NationalHoliday): string {
  const base = h.id === "DECREE_EXTRA" && h.label && getLanguage() === "es" ? h.label : t(`holiday.${h.id}`);
  if (!h.originalDateKey) return base;
  return `${base} (${t("holiday.moved", { date: formatDate(fromDateKey(h.originalDateKey)!) })})`;
}

export function getHolidays(year: number): HolidayInfo[] {
  return getParaguayHolidays(year).map((h) => ({ date: fromDateKey(h.dateKey)!, name: holidayName(h) }));
}

export function getHoliday(date: Date): HolidayInfo | null {
  const key = toDateKey(date);
  const h = getParaguayHolidays(date.getFullYear()).find((x) => x.dateKey === key);
  return h ? { date: fromDateKey(h.dateKey)!, name: holidayName(h) } : null;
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
