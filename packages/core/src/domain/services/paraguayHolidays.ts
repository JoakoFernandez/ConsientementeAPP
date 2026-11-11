// National holidays of Paraguay per Ley N° 7544/2025 (promulgated 3 Sep 2025).
// Art. 1 lists the holidays; Art. 2/3 let the Executive move the movable ones by decree to the
// previous or next Monday each year; Art. 4 allows up to three extra days per year by decree.
// Decree moves and extras cannot be computed, so known ones are listed in DECREES. Update it
// every year when the Executive publishes them (users can also adjust days in the app).

import { toDateKey } from "./dateKey";

export type HolidayId =
  | "NEW_YEAR"
  | "HEROES"
  | "HOLY_THURSDAY"
  | "GOOD_FRIDAY"
  | "LABOUR"
  | "INDEPENDENCE_14"
  | "INDEPENDENCE_15"
  | "CHACO_PEACE"
  | "CONSTITUTION"
  | "ASUNCION"
  | "BOQUERON"
  | "CAACUPE"
  | "CHRISTMAS"
  | "DECREE_EXTRA";

export interface NationalHoliday {
  /** Local "YYYY-MM-DD" of the day off. */
  dateKey: string;
  id: HolidayId;
  /** Set when a decree moved the holiday: the date fixed by law. */
  originalDateKey?: string;
  /** Free-text name, only for DECREE_EXTRA. */
  label?: string;
}

interface LawHoliday {
  id: HolidayId;
  month: number; // 1-based
  day: number;
  movable: boolean;
}

export const LAW_HOLIDAYS: LawHoliday[] = [
  { id: "NEW_YEAR", month: 1, day: 1, movable: false },
  { id: "HEROES", month: 3, day: 1, movable: true },
  { id: "LABOUR", month: 5, day: 1, movable: false },
  { id: "INDEPENDENCE_14", month: 5, day: 14, movable: false },
  { id: "INDEPENDENCE_15", month: 5, day: 15, movable: false },
  { id: "CHACO_PEACE", month: 6, day: 12, movable: true },
  { id: "CONSTITUTION", month: 6, day: 20, movable: true },
  { id: "ASUNCION", month: 8, day: 15, movable: false },
  { id: "BOQUERON", month: 9, day: 29, movable: true },
  { id: "CAACUPE", month: 12, day: 8, movable: false },
  { id: "CHRISTMAS", month: 12, day: 25, movable: false },
];

interface YearDecrees {
  /** Movable holiday -> new "MM-DD". */
  moves: Partial<Record<HolidayId, string>>;
  extras: { monthDay: string; label: string }[];
}

export const DECREES: Record<number, YearDecrees> = {
  2026: {
    moves: {
      HEROES: "03-02", // Sun 1 Mar -> Mon 2 Mar
      CONSTITUTION: "06-22", // Sat 20 Jun -> Mon 22 Jun (Decreto 6215)
      BOQUERON: "09-28", // Tue 29 Sep -> Mon 28 Sep
    },
    extras: [{ monthDay: "06-30", label: "Feriado por el Mundial 2026 (Decreto 6280)" }],
  },
};

/** Easter Sunday (Gregorian, anonymous algorithm), local midnight. */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month, day);
}

function key(year: number, month: number, day: number): string {
  return toDateKey(new Date(year, month - 1, day));
}

/** All national holidays of `year`, sorted by date, with known decree moves and extras applied. */
export function getParaguayHolidays(year: number): NationalHoliday[] {
  const decrees = DECREES[year];
  const holidays: NationalHoliday[] = LAW_HOLIDAYS.map((h) => {
    const lawKey = key(year, h.month, h.day);
    const moved = h.movable ? decrees?.moves[h.id] : undefined;
    if (!moved) return { dateKey: lawKey, id: h.id };
    const [mm, dd] = moved.split("-").map(Number);
    return { dateKey: key(year, mm, dd), id: h.id, originalDateKey: lawKey };
  });

  const easter = easterSunday(year);
  holidays.push({ dateKey: key(year, easter.getMonth() + 1, easter.getDate() - 3), id: "HOLY_THURSDAY" });
  holidays.push({ dateKey: key(year, easter.getMonth() + 1, easter.getDate() - 2), id: "GOOD_FRIDAY" });

  for (const extra of decrees?.extras ?? []) {
    const [mm, dd] = extra.monthDay.split("-").map(Number);
    holidays.push({ dateKey: key(year, mm, dd), id: "DECREE_EXTRA", label: extra.label });
  }

  return holidays.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}
