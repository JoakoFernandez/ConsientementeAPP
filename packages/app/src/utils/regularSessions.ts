import { CancelReason, ScheduleSession, SessionStatus } from "@consientemente/core";
import { createPatientRepository, createSessionRepository } from "../adapters/repositoryFactory";
import { getDayRange, toDateKey } from "./date";
import { getHoliday, getVacation } from "./holidays";
import { regularSlotsOn, slotKey, DEFAULT_SESSION_DURATION } from "./schedule";

// Regular-schedule sessions are created lazily, one day at a time, by every screen that shows that
// day (calendar, dashboard, reminders), so counts never depend on having opened the calendar first.

const sessionRepo = createSessionRepository();
const patientRepo = createPatientRepository();
const scheduleUseCase = new ScheduleSession(sessionRepo);
const running = new Map<string, Promise<number>>();

/**
 * Creates the missing regular sessions of `day`. Any existing session at a slot (including
 * cancelled, removed or rescheduled placeholders) counts as existing, so nothing is re-added.
 * On a holiday or vacation day they are created already cancelled with that reason.
 * Returns how many were created.
 */
export function ensureRegularSessions(day: Date): Promise<number> {
  const key = toDateKey(day);
  const inProgress = running.get(key);
  if (inProgress) return inProgress;
  const work = (async () => {
    const { from, to } = getDayRange(day);
    const [sessions, patients] = await Promise.all([sessionRepo.findByDateRange(from, to), patientRepo.findAll()]);
    const existing = new Set(sessions.map((s) => slotKey(s.patientId, new Date(s.date))));
    const cancelReason = getHoliday(day) ? CancelReason.HOLIDAY : getVacation(day) ? CancelReason.VACATION : undefined;
    let created = 0;
    for (const slot of regularSlotsOn(day, patients)) {
      const k = slotKey(slot.patient.id, slot.date);
      if (existing.has(k)) continue;
      existing.add(k);
      await scheduleUseCase.execute({
        patientId: slot.patient.id,
        date: slot.date,
        duration: DEFAULT_SESSION_DURATION,
        status: cancelReason ? SessionStatus.CANCELLED : SessionStatus.WAITING_CONFIRMATION,
        cancelReason,
      });
      created++;
    }
    return created;
  })().finally(() => running.delete(key));
  running.set(key, work);
  return work;
}
