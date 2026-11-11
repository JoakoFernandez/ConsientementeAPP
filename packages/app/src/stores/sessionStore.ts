import { create } from "zustand";
import { Session, SessionStatus, CancelReason } from "@consientemente/core";
import {
  ScheduleSession,
  CompleteSession,
  CancelSession,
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
const scheduleUseCase = new ScheduleSession(repo);
const completeUseCase = new CompleteSession(repo);
const cancelUseCase = new CancelSession(repo);
const setStatusUseCase = new SetSessionStatus(repo);
const getByRangeUseCase = new GetSessionsByDateRange(repo);
const reminderSentUseCase = new MarkReminderSent(repo);
const rescheduleUseCase = new RescheduleSession(repo);
const attendanceUseCase = new MarkSessionAttendance(
  repo,
  createPaymentRepository(),
  createPatientRepository(),
  createClinicProfileRepository()
);

interface SessionState {
  sessions: Session[];
  loading: boolean;
  loadByDate: (date: Date) => Promise<void>;
  loadByRange: (from: Date, to: Date) => Promise<void>;
  loadByPatient: (patientId: string) => Promise<void>;
  schedule: (input: Parameters<typeof scheduleUseCase.execute>[0]) => Promise<Session>;
  complete: (id: string) => Promise<void>;
  cancel: (id: string) => Promise<void>;
  setStatus: (id: string, status: SessionStatus, cancelReason?: CancelReason) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Attended -> COMPLETED (+ pending charge for per-session patients); not attended -> NO_SHOW. */
  markAttendance: (id: string, attended: boolean) => Promise<void>;
  markReminderSent: (id: string) => Promise<void>;
  reschedule: (id: string, date: Date) => Promise<void>;
}

export const useSessionStore = create<SessionState>((set) => ({
  sessions: [],
  loading: false,
  loadByDate: async (date: Date) => {
    set({ loading: true });
    const sessions = await repo.findByDate(date);
    set({ sessions, loading: false });
  },
  loadByRange: async (from: Date, to: Date) => {
    set({ loading: true });
    const sessions = await getByRangeUseCase.execute(from, to);
    set({ sessions, loading: false });
  },
  loadByPatient: async (patientId: string) => {
    set({ loading: true });
    const sessions = await repo.findByPatientId(patientId);
    set({ sessions, loading: false });
  },
  schedule: async (input) => {
    const session = await scheduleUseCase.execute(input);
    set((state) => ({ sessions: [...state.sessions, session] }));
    return session;
  },
  complete: async (id: string) => {
    await completeUseCase.execute(id);
    set((state) => ({
      sessions: state.sessions.map((s) => (s.id === id ? { ...s, status: "COMPLETED" as any, updatedAt: new Date() } : s)),
    }));
  },
  cancel: async (id: string) => {
    await cancelUseCase.execute(id);
    set((state) => ({
      sessions: state.sessions.map((s) => (s.id === id ? { ...s, status: "CANCELLED" as any, updatedAt: new Date() } : s)),
    }));
  },
  setStatus: async (id, status, cancelReason) => {
    await setStatusUseCase.execute(id, status, cancelReason);
    const updated = await repo.findById(id);
    if (!updated) return;
    set((state) => ({ sessions: state.sessions.map((s) => (s.id === id ? updated : s)) }));
  },
  markAttendance: async (id, attended) => {
    await attendanceUseCase.execute(id, attended);
    const updated = await repo.findById(id);
    if (!updated) return;
    set((state) => ({ sessions: state.sessions.map((s) => (s.id === id ? updated : s)) }));
  },
  markReminderSent: async (id) => {
    await reminderSentUseCase.execute(id);
    const updated = await repo.findById(id);
    if (!updated) return;
    set((state) => ({ sessions: state.sessions.map((s) => (s.id === id ? updated : s)) }));
  },
  reschedule: async (id, date) => {
    const moved = await rescheduleUseCase.execute(id, date);
    set((state) => ({ sessions: state.sessions.map((s) => (s.id === id ? moved : s)) }));
  },
  remove: async (id: string) => {
    await repo.delete(id);
    set((state) => ({ sessions: state.sessions.filter((s) => s.id !== id) }));
  },
}));
