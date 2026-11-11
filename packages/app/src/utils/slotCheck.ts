import { findOverlaps } from "@consientemente/core";
import { createPatientRepository, createSessionRepository } from "../adapters/repositoryFactory";
import { t } from "../i18n";
import { getDayRange } from "./date";
import { getHoliday, getVacation } from "./holidays";
import { formatTime } from "./date";

const sessionRepo = createSessionRepository();
const patientRepo = createPatientRepository();

/** Warnings for booking/moving a session into a slot: overlaps, holiday, vacation. Empty if clear. */
export async function slotWarnings(date: Date, duration: number, excludeId?: string): Promise<string[]> {
  const { from, to } = getDayRange(date);
  const [daySessions, patients] = await Promise.all([sessionRepo.findByDateRange(from, to), patientRepo.findAll()]);
  const warnings = findOverlaps({ id: excludeId, date, duration }, daySessions).map((s) =>
    t("week.overlap", {
      name: patients.find((p) => p.id === s.patientId)?.name ?? t("common.unknown"),
      time: formatTime(new Date(s.date)),
    })
  );
  const holiday = getHoliday(date);
  if (holiday) warnings.push(`${t("calendar.holiday")}: ${holiday.name}`);
  if (getVacation(date)) warnings.push(t("dayOff.vacationWarning"));
  return warnings;
}
