import { Patient, RegularSchedule } from "@consientemente/core";
import { getWeekDay } from "./holidays";

export const DEFAULT_SESSION_DURATION = 50;

/** Date of a regular slot ("HH:MM") on `day`. */
export function slotDate(day: Date, time: string): Date {
  const [h, m] = time.split(":").map((n) => parseInt(n, 10));
  const d = new Date(day);
  d.setHours(h || 9, m || 0, 0, 0);
  return d;
}

/** Identity of a session slot: same patient at the same local time. */
export function slotKey(patientId: string, date: Date): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${patientId}|${hh}:${mm}`;
}

/** Regular slots of active patients that fall on `day`. */
export function regularSlotsOn(day: Date, patients: Patient[]): { patient: Patient; schedule: RegularSchedule; date: Date }[] {
  const weekDay = getWeekDay(day);
  return patients.flatMap((patient) =>
    patient.isActive
      ? patient.regularSchedules
          .filter((sc) => sc.weekDay === weekDay)
          .map((schedule) => ({ patient, schedule, date: slotDate(day, schedule.time) }))
      : []
  );
}
