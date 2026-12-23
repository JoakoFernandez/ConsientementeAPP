import { create } from "zustand";
import { Session, SessionStatus, CancelReason, RescheduleOptions } from "@consientemente/core";
import {
  ScheduleSession,
  SetSessionStatus,
  GetSessionsByDateRange,
  MarkSessionAttendance,
  MarkReminderSent,
  RescheduleSession,
} from "@consientemente/core";
import {
  createSessionRepository,
  createPaymentRepository,
  createPatientRepository,
  createClinicProfileRepository,
} from "../adapters/repositoryFactory";

const repo = createSessionRepository();
const paymentRepo = createPaymentRepository();
const scheduleUseCase = new ScheduleSession(repo);
const setStatusUseCase = new SetSessionStatus(repo, paymentRepo);
const getByRangeUseCase = new GetSessionsByDateRange(repo);
const reminderSentUseCase = new MarkReminderSent(repo);
const rescheduleUseCase = new RescheduleSession(repo);
const attendanceUseCase = new MarkSessionAttendance(repo, paymentRepo, createPatientRepository(), createClinicProfileRepository());

// Several screens share this list; only the latest load may replace it, so a slow
// earlier response (fast month/tab switching) cannot overwrite a newer one.
let lastLoad = 0;

interface SessionState {
  sessions: Session[];
  loading: boolean;
  loadByRange: (from: Date, to: Date) => Promise<void>;
  loadByPatient: (patientId: string) => Promise<void>;
  schedule: (input: Parameters<typeof scheduleUseCase.execute>[0]) => Promise<Session>;
  /** Leaving COMPLETED / NO_SHOW removes the session's unpaid charge. */
  setStatus: (id: string, status: SessionStatus, cancelReason?: CancelReason) => Promise<void>;
  /** Attended -> COMPLETED (+ pending charge for per-session patients); not attended -> NO_SHOW. */
  markAttendance: (id: string, attended: boolean) => Promise<void>;
  markReminderSent: (id: string) => Promise<void>;
  reschedule: (id: string, date: Date, options?: RescheduleOptions) => Promise<void>;
}

export const useSessionStore = create<SessionState>((set) => {
  async function load(fetch: () => Promise<Session[]>) {
    const token = ++lastLoad;
    set({ loading: true });
    try {
      const sessions = await fetch();
      if (token === lastLoad) set({ sessions });
    } finally {
      if (token === lastLoad) set({ loading: false });
    }
  }
  async function refresh(id: string) {
    const updated = await repo.findById(id);
    if (updated) set((state) => ({ sessions: state.sessions.map((s) => (s.id === id ? updated : s)) }));
  }

  return {
    sessions: [],
    loading: false,
    loadByRange: (from, to) => load(() => getByRangeUseCase.execute(from, to)),
    loadByPatient: (patientId) => load(() => repo.findByPatientId(patientId)),
    schedule: async (input) => {
      const session = await scheduleUseCase.execute(input);
      set((state) => ({ sessions: [...state.sessions, session] }));
      return session;
    },
    setStatus: async (id, status, cancelReason) => {
      await setStatusUseCase.execute(id, status, cancelReason);
      await refresh(id);
    },
    markAttendance: async (id, attended) => {
      await attendanceUseCase.execute(id, attended);
      await refresh(id);
    },
    markReminderSent: async (id) => {
      await reminderSentUseCase.execute(id);
      await refresh(id);
    },
    reschedule: async (id, date, options) => {
      const moved = await rescheduleUseCase.execute(id, date, undefined, options);
      set((state) => ({ sessions: state.sessions.map((s) => (s.id === id ? moved : s)) }));
    },
  };
});
