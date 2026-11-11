import { fromDateKey } from "./dateKey";
import { PatientAgeCategory } from "../value-objects/PatientAgeCategory";

export const ADULT_AGE = 18;

/** Birthday of a "YYYY-MM-DD" birth date in `year`; Feb 29 falls on Feb 28 in non-leap years. */
export function birthdayInYear(birthDate: string, year: number): Date | null {
  const birth = fromDateKey(birthDate);
  if (!birth) return null;
  const day = new Date(year, birth.getMonth(), birth.getDate());
  return day.getMonth() === birth.getMonth() ? day : new Date(year, birth.getMonth() + 1, 0);
}

/** Age in whole years on `on`, or null if the birth date is invalid or in the future. */
export function ageOn(birthDate: string, on: Date): number | null {
  const birth = fromDateKey(birthDate);
  if (!birth || birth > on) return null;
  const thisYear = birthdayInYear(birthDate, on.getFullYear())!;
  const today = new Date(on.getFullYear(), on.getMonth(), on.getDate());
  return on.getFullYear() - birth.getFullYear() - (today < thisYear ? 1 : 0);
}

/** Next birthday on or after the day of `from` (local midnight). */
export function nextBirthday(birthDate: string, from: Date): Date | null {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const thisYear = birthdayInYear(birthDate, today.getFullYear());
  if (!thisYear) return null;
  return thisYear >= today ? thisYear : birthdayInYear(birthDate, today.getFullYear() + 1);
}

export function ageCategoryFor(age: number): PatientAgeCategory {
  return age < ADULT_AGE ? PatientAgeCategory.MINOR : PatientAgeCategory.ADULT;
}
