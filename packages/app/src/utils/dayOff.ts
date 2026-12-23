import {
  CalendarException,
  CalendarExceptionKind,
  CancelReason,
  ScheduleSession,
  Session,
  SessionStatus,
  SetSessionStatus,
  eachDateKey,
  fromDateKey,
} from "@consientemente/core";
import { createPatientRepository, createPaymentRepository, createSessionRepository } from "../adapters/repositoryFactory";
import { useCalendarExceptionStore } from "../stores/calendarExceptionStore";
import { getHoliday } from "./holidays";
import { regularSlotsOn, slotKey, DEFAULT_SESSION_DURATION } from "./schedule";

// Vacations and holiday changes affect sessions across days that may not be loaded in any store,
// so this module talks to the repositories directly through the core use-cases.

const sessionRepo = createSessionRepository();
const patientRepo = createPatientRepository();
const scheduleUseCase = new ScheduleSession(sessionRepo);
const setStatusUseCase = new SetSessionStatus(sessionRepo, createPaymentRepository());

const ACTIVE_STATUSES = new Set<string>([
  SessionStatus.WAITING_CONFIRMATION,
  SessionStatus.CONFIRMED,
  SessionStatus.SCHEDULED,
]);

export function isActiveSession(s: Session): boolean {
  return ACTIVE_STATUSES.has(s.status);
}

/** A booked session (or a regular slot not created yet) that blocks a day off. */
export interface DayConflict {
  date: Date;
  patientId: string;
  patientName: string;
  /** null when it is a regular slot that has not been materialised yet. */
  session: Session | null;
}

function rangeOf(startKey: string, endKey: string): { from: Date; to: Date } {
  const from = fromDateKey(startKey)!;
  const end = fromDateKey(endKey)!;
  return { from, to: new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1) };
}

/**
 * Active sessions between two day keys (inclusive). With `includeRegularSlots`, regular-schedule
 * slots of non-holiday days that have no session yet are included too.
 */
export async function findConflicts(
  startKey: string,
  endKey: string,
  includeRegularSlots: boolean
): Promise<DayConflict[]> {
  const { from, to } = rangeOf(startKey, endKey);
  const [sessions, patients] = await Promise.all([
    sessionRepo.findByDateRange(from, to),
    patientRepo.findAll(),
  ]);
  const nameOf = (id: string) => patients.find((p) => p.id === id)?.name ?? "";

  const conflicts: DayConflict[] = sessions
    .filter(isActiveSession)
    .map((s) => ({ date: new Date(s.date), patientId: s.patientId, patientName: nameOf(s.patientId), session: s }));

  if (includeRegularSlots) {
    const existing = new Set(sessions.map((s) => `${new Date(s.date).toDateString()}|${slotKey(s.patientId, new Date(s.date))}`));
    for (const key of eachDateKey(startKey, endKey)) {
      const day = fromDateKey(key)!;
      if (getHoliday(day)) continue; // regular slots on holidays are created already cancelled
      for (const slot of regularSlotsOn(day, patients)) {
        if (existing.has(`${day.toDateString()}|${slotKey(slot.patient.id, slot.date)}`)) continue;
        conflicts.push({ date: slot.date, patientId: slot.patient.id, patientName: slot.patient.name, session: null });
      }
    }
  }
  return conflicts.sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** Cancels existing sessions and creates missing regular slots as cancelled, with `reason`. */
export async function cancelConflicts(conflicts: DayConflict[], reason: CancelReason): Promise<void> {
  for (const c of conflicts) {
    if (c.session) {
      await setStatusUseCase.execute(c.session.id, SessionStatus.CANCELLED, reason);
    } else {
      await scheduleUseCase.execute({
        patientId: c.patientId,
        date: c.date,
        duration: DEFAULT_SESSION_DURATION,
        status: SessionStatus.CANCELLED,
        cancelReason: reason,
      });
    }
  }
}

/** Reactivates sessions cancelled for `reason` between two day keys. Returns how many. */
export async function reactivateCancelled(startKey: string, endKey: string, reason: CancelReason): Promise<number> {
  const { from, to } = rangeOf(startKey, endKey);
  const sessions = await sessionRepo.findByDateRange(from, to);
  const toReactivate = sessions.filter((s) => s.status === SessionStatus.CANCELLED && s.cancelReason === reason);
  for (const s of toReactivate) await setStatusUseCase.execute(s.id, SessionStatus.WAITING_CONFIRMATION);
  return toReactivate.length;
}

/** Saves a calendar exception after cancelling the given conflicts with the matching reason. */
export async function addDayOff(
  kind: CalendarExceptionKind,
  startKey: string,
  endKey: string,
  note: string,
  conflicts: DayConflict[]
): Promise<CalendarException> {
  const reason = kind === CalendarExceptionKind.VACATION ? CancelReason.VACATION : CancelReason.HOLIDAY;
  await cancelConflicts(conflicts, reason);
  return useCalendarExceptionStore.getState().add({ kind, startDate: startKey, endDate: endKey, note });
}

/**
 * Removes an exception and restores the sessions it affected:
 * vacation / extra holiday -> reactivate the sessions cancelled because of it;
 * working-day override -> the holiday applies again, so that day's active sessions are cancelled.
 */
export async function removeDayOff(exception: CalendarException): Promise<void> {
  await useCalendarExceptionStore.getState().remove(exception.id);
  if (exception.kind === CalendarExceptionKind.VACATION) {
    await reactivateCancelled(exception.startDate, exception.endDate, CancelReason.VACATION);
  } else if (exception.kind === CalendarExceptionKind.EXTRA_HOLIDAY) {
    await reactivateCancelled(exception.startDate, exception.endDate, CancelReason.HOLIDAY);
  } else {
    await cancelConflicts(await findConflicts(exception.startDate, exception.endDate, false), CancelReason.HOLIDAY);
  }
}

/** Marks a national holiday as a working day and reactivates the sessions cancelled for it. */
export async function markWorkingDay(dateKey: string): Promise<void> {
  await useCalendarExceptionStore.getState().add({
    kind: CalendarExceptionKind.WORKING_DAY,
    startDate: dateKey,
    endDate: dateKey,
  });
  await reactivateCancelled(dateKey, dateKey, CancelReason.HOLIDAY);
}
