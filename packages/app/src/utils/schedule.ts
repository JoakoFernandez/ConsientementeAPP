import { Patient, RegularSchedule } from "@consientemente/core";
import { getWeekDay } from "./holidays";

export const DEFAULT_SESSION_DURATION = 50;

/** Date of a regular slot ("HH:MM") on `day`. */
export function slotDate(day: Date, time: string): Date {
  const [h, m] = time.split(":").map((n) => parseInt(n, 10));
  const d = new Date(day);
  // Only an unreadable time falls back to 09:00; "00:30" is a real time.
  d.setHours(Number.isNaN(h) ? 9 : h, Number.isNaN(m) ? 0 : m, 0, 0);
  return d;
}

/** True when `date` is one of the patient's regular slots (weekday + time). */
export function isRegularSlot(patient: Patient, date: Date): boolean {
  return regularSlotsOn(date, [patient]).some((slot) => slot.date.getTime() === date.getTime());
}

/** Identity of a session slot: same patient at the same local time. */
export function slotKey(patientId: string, date: Date): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${patientId}|${hh}:${mm}`;
}

/**
 * Regular slots of active patients that fall on `day`. Days before the patient was registered
 * have none, so browsing old months does not invent sessions that never happened.
 */
export function regularSlotsOn(day: Date, patients: Patient[]): { patient: Patient; schedule: RegularSchedule; date: Date }[] {
  const weekDay = getWeekDay(day);
  const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  return patients.flatMap((patient) =>
    patient.isActive && new Date(patient.createdAt) < dayEnd
      ? patient.regularSchedules
          .filter((sc) => sc.weekDay === weekDay)
          .map((schedule) => ({ patient, schedule, date: slotDate(day, schedule.time) }))
      : []
  );
}
