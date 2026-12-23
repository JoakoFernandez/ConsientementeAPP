import { Patient, PatientAgeCategory, ageCategoryFor, ageOn, birthdayInYear, nextBirthday, toDateKey } from "@consientemente/core";
import { isSameDay } from "./date";

export interface BirthdayInfo {
  patient: Patient;
  date: Date;
  /** Age the patient turns that day. */
  turns: number;
}

function birthYear(p: Patient): number {
  return Number(p.birthDate!.slice(0, 4));
}

/** Current age: from the birth date when known, otherwise the stored age. */
export function displayAge(p: Patient): number {
  return (p.birthDate ? ageOn(p.birthDate, new Date()) : null) ?? p.age;
}

/** Minor/adult today. With a birth date it is derived (the stored category goes stale on the 18th birthday). */
export function displayIsMinor(p: Patient): boolean {
  return p.birthDate ? ageCategoryFor(displayAge(p)) === PatientAgeCategory.MINOR : p.ageCategory === PatientAgeCategory.MINOR;
}

export function birthdaysOn(date: Date, patients: Patient[]): BirthdayInfo[] {
  return patients
    .filter((p) => p.isActive && p.birthDate)
    .map((p) => ({ patient: p, date: birthdayInYear(p.birthDate!, date.getFullYear())! }))
    .filter((b) => b.date && isSameDay(b.date, date))
    .map((b) => ({ ...b, turns: date.getFullYear() - birthYear(b.patient) }));
}

/** Day keys between `from` (inclusive) and `to` (exclusive) with at least one birthday. */
export function birthdayKeysInRange(from: Date, to: Date, patients: Patient[]): Set<string> {
  const keys = new Set<string>();
  for (const p of patients) {
    if (!p.isActive || !p.birthDate) continue;
    for (let y = from.getFullYear(); y <= to.getFullYear(); y++) {
      const d = birthdayInYear(p.birthDate, y);
      if (d && d >= from && d < to) keys.add(toDateKey(d));
    }
  }
  return keys;
}

/** Birthdays in the next `days` days, today included, soonest first. */
export function upcomingBirthdays(patients: Patient[], from: Date, days = 7): BirthdayInfo[] {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + days);
  return patients
    .filter((p) => p.isActive && p.birthDate)
    .flatMap((p) => {
      // A malformed birth date (e.g. from an old backup) has no next birthday: skip it.
      const date = nextBirthday(p.birthDate!, start);
      return date ? [{ patient: p, date, turns: date.getFullYear() - birthYear(p) }] : [];
    })
    .filter((b) => b.date < end)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}
