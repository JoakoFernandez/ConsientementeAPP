import { getLanguage } from "../i18n";

export function getLocale(): string {
  const l = getLanguage();
  return l === "it" ? "it-IT" : l === "en" ? "en-US" : "es-AR";
}

export function getMonthNames(): string[] {
  const names = Array.from({ length: 12 }, (_, i) =>
    new Intl.DateTimeFormat(getLocale(), { month: "long" }).format(new Date(2000, i, 1))
  );
  return names.map((n) => n.charAt(0).toUpperCase() + n.slice(1));
}

export function getMonthDays(year: number, month: number): Date[] {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const days: Date[] = [];

  // Weeks start on Monday, like the week view.
  const startPad = (firstDay.getDay() + 6) % 7;
  for (let i = startPad - 1; i >= 0; i--) {
    const d = new Date(year, month, -i);
    days.push(d);
  }
  for (let d = 1; d <= lastDay.getDate(); d++) {
    days.push(new Date(year, month, d));
  }

  const remaining = 42 - days.length;
  for (let i = 1; i <= remaining; i++) {
    days.push(new Date(year, month + 1, i));
  }

  return days;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function isSameMonth(date: Date, month: Date): boolean {
  return date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth();
}

/** "miércoles 23 de diciembre" (no year), for headings. */
export function formatLongDay(date: Date): string {
  try {
    const text = date.toLocaleDateString(getLocale(), { weekday: "long", day: "numeric", month: "long" });
    return text.charAt(0).toUpperCase() + text.slice(1);
  } catch {
    return formatDate(date);
  }
}

export function formatDate(date: Date): string {
  if (!date || Number.isNaN(date.getTime())) return "--";
  try {
    return date.toLocaleDateString(getLocale(), { year: "numeric", month: "long", day: "numeric" });
  } catch {
    return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
  }
}

export function formatTime(date: Date): string {
  if (!date || Number.isNaN(date.getTime())) return "--:--";
  try {
    // 24-hour clock in Spanish and Italian ("15:00", not "03:00 p. m.").
    return date.toLocaleTimeString(getLocale(), { hour: "2-digit", minute: "2-digit", hour12: getLanguage() === "en" });
  } catch {
    const h = String(date.getHours()).padStart(2, "0");
    const m = String(date.getMinutes()).padStart(2, "0");
    return `${h}:${m}`;
  }
}

// Local-time "YYYY-MM-DD" day keys live in core. Never use toISOString() for day keys: it is UTC.
export { toDateKey, fromDateKey, eachDateKey } from "@consientemente/core";

// All ranges are half-open: `from` inclusive, `to` exclusive (start of the next period).
export function getDayRange(date: Date): { from: Date; to: Date } {
  const from = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const to = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  return { from, to };
}

export function getWeekRange(date: Date): { from: Date; to: Date } {
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  const from = new Date(date.getFullYear(), date.getMonth(), diff);
  const to = new Date(date.getFullYear(), date.getMonth(), diff + 7);
  return { from, to };
}

export function getMonthRange(date: Date): { from: Date; to: Date } {
  const from = new Date(date.getFullYear(), date.getMonth(), 1);
  const to = new Date(date.getFullYear(), date.getMonth() + 1, 1);
  return { from, to };
}

/** "DD/MM/YYYY" as typed in the forms. */
export function toDateText(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${d}/${m}/${date.getFullYear()}`;
}

/** Parses "DD/MM/YYYY" into a local-midnight Date, or null if it is not a real date. */
export function parseDateText(text: string): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return date;
}
