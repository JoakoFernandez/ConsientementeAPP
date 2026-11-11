// Local-time "YYYY-MM-DD" day keys. Never derive day keys from toISOString(): it is UTC.

export function toDateKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses a "YYYY-MM-DD" key into a local-midnight Date, or null if it is not a real date. */
export function fromDateKey(key: string): Date | null {
  const m = DATE_KEY_RE.exec(key);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return date;
}

export function isDateKey(value: unknown): value is string {
  return typeof value === "string" && fromDateKey(value) !== null;
}

/** Inclusive list of day keys from `start` to `end` ("YYYY-MM-DD"). */
export function eachDateKey(start: string, end: string): string[] {
  const from = fromDateKey(start);
  const to = fromDateKey(end);
  if (!from || !to) return [];
  const keys: string[] = [];
  for (const d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) keys.push(toDateKey(d));
  return keys;
}
