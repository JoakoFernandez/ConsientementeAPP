import { describe, it, expect, vi, beforeEach } from "vitest";
import { ScheduleSession } from "../sessions/ScheduleSession";
import { CompleteSession } from "../sessions/CompleteSession";
import { CancelSession } from "../sessions/CancelSession";
import { SetSessionStatus } from "../sessions/SetSessionStatus";
import { GetSessionsByDateRange } from "../sessions/GetSessionsByDateRange";
import { Session } from "../../domain/entities/Session";
import { SessionRepository } from "../../domain/ports/SessionRepository";
import { SessionStatus } from "../../domain/value-objects/SessionStatus";
import { CancelReason } from "../../domain/value-objects/CancelReason";

function createMockRepo(): SessionRepository {
  const sessions = new Map<string, Session>();
  return {
    findById: vi.fn(async (id: string) => sessions.get(id) ?? null),
    findAll: vi.fn(async () => Array.from(sessions.values())),
    findByDateRange: vi.fn(async (from: Date, to: Date) =>
      Array.from(sessions.values()).filter((s) => s.date >= from && s.date < to)
    ),
    findByPatientId: vi.fn(async (patientId: string) =>
      Array.from(sessions.values()).filter((s) => s.patientId === patientId)
    ),
    findByDate: vi.fn(async (date: Date) =>
      Array.from(sessions.values()).filter(
        (s) => s.date.toDateString() === date.toDateString()
      )
    ),
    save: vi.fn(async (s: Session) => { sessions.set(s.id, s); }),
    delete: vi.fn(async (id: string) => { sessions.delete(id); }),
  };
}

describe("ScheduleSession", () => {
  it("creates a session with correct fields", async () => {
    const repo = createMockRepo();
    const useCase = new ScheduleSession(repo);

    const session = await useCase.execute({
      patientId: "patient-1",
      date: new Date("2026-07-01T09:00:00"),
      duration: 50,
    });

    expect(session.id).toBeDefined();
    expect(session.patientId).toBe("patient-1");
    expect(session.duration).toBe(50);
    expect(session.status).toBe(SessionStatus.WAITING_CONFIRMATION);
    expect(session.notes).toBe("");
  });

  it("accepts an explicit status", async () => {
    const repo = createMockRepo();
    const useCase = new ScheduleSession(repo);

    const session = await useCase.execute({
      patientId: "patient-1",
      date: new Date("2026-07-01T09:00:00"),
      duration: 50,
      status: SessionStatus.CONFIRMED,
    });

    expect(session.status).toBe(SessionStatus.CONFIRMED);
  });

  it("creates a session with optional notes", async () => {
    const repo = createMockRepo();
    const useCase = new ScheduleSession(repo);

    const session = await useCase.execute({
      patientId: "patient-1",
      date: new Date("2026-07-01T10:00:00"),
      duration: 45,
      notes: "Sesión de seguimiento",
    });

    expect(session.notes).toBe("Sesión de seguimiento");
  });
});

describe("CompleteSession", () => {
  it("marks a session as completed", async () => {
    const repo = createMockRepo();
    const schedule = new ScheduleSession(repo);
    const complete = new CompleteSession(repo);

    const created = await schedule.execute({
      patientId: "patient-1",
      date: new Date(),
      duration: 50,
    });

    await complete.execute(created.id);

    const updated = await repo.findById(created.id);
    expect(updated!.status).toBe(SessionStatus.COMPLETED);
  });

  it("throws when session not found", async () => {
    const repo = createMockRepo();
    const complete = new CompleteSession(repo);

    await expect(complete.execute("nonexistent")).rejects.toThrow("Session not found");
  });
});

describe("CancelSession", () => {
  it("marks a session as cancelled", async () => {
    const repo = createMockRepo();
    const schedule = new ScheduleSession(repo);
    const cancel = new CancelSession(repo);

    const created = await schedule.execute({
      patientId: "patient-1",
      date: new Date(),
      duration: 50,
    });

    await cancel.execute(created.id);

    const updated = await repo.findById(created.id);
    expect(updated!.status).toBe(SessionStatus.CANCELLED);
  });

  it("throws when session not found", async () => {
    const repo = createMockRepo();
    const cancel = new CancelSession(repo);

    await expect(cancel.execute("nonexistent")).rejects.toThrow("Session not found");
  });
});

describe("SetSessionStatus", () => {
  it("updates the session status", async () => {
    const repo = createMockRepo();
    const schedule = new ScheduleSession(repo);
    const setStatus = new SetSessionStatus(repo);

    const created = await schedule.execute({
      patientId: "patient-1",
      date: new Date(),
      duration: 50,
    });

    await setStatus.execute(created.id, SessionStatus.CONFIRMED);

    const updated = await repo.findById(created.id);
    expect(updated!.status).toBe(SessionStatus.CONFIRMED);
  });

  it("throws when session not found", async () => {
    const repo = createMockRepo();
    const setStatus = new SetSessionStatus(repo);

    await expect(setStatus.execute("nonexistent", SessionStatus.CONFIRMED)).rejects.toThrow("Session not found");
  });
});

describe("cancel reasons", () => {
  it("creates a regular slot already cancelled due to a holiday", async () => {
    const repo = createMockRepo();
    const session = await new ScheduleSession(repo).execute({
      patientId: "p1",
      date: new Date(2026, 4, 14, 10, 0),
      duration: 50,
      status: SessionStatus.CANCELLED,
      cancelReason: CancelReason.HOLIDAY,
    });
    expect(session.status).toBe(SessionStatus.CANCELLED);
    expect(session.cancelReason).toBe(CancelReason.HOLIDAY);
  });

  it("has no reason for active sessions and defaults cancellations to REMOVED", async () => {
    const repo = createMockRepo();
    const schedule = new ScheduleSession(repo);
    const setStatus = new SetSessionStatus(repo);
    const s = await schedule.execute({ patientId: "p1", date: new Date(), duration: 50 });
    expect(s.cancelReason).toBeNull();

    await setStatus.execute(s.id, SessionStatus.CANCELLED);
    expect((await repo.findById(s.id))?.cancelReason).toBe(CancelReason.REMOVED);

    await setStatus.execute(s.id, SessionStatus.CANCELLED, CancelReason.VACATION);
    expect((await repo.findById(s.id))?.cancelReason).toBe(CancelReason.VACATION);
  });

  it("clears the reason when a cancelled session is reactivated", async () => {
    const repo = createMockRepo();
    const s = await new ScheduleSession(repo).execute({
      patientId: "p1", date: new Date(), duration: 50, status: SessionStatus.CANCELLED, cancelReason: CancelReason.HOLIDAY,
    });
    await new SetSessionStatus(repo).execute(s.id, SessionStatus.WAITING_CONFIRMATION);
    const after = await repo.findById(s.id);
    expect(after?.status).toBe(SessionStatus.WAITING_CONFIRMATION);
    expect(after?.cancelReason).toBeNull();
  });
});

describe("GetSessionsByDateRange", () => {
  it("returns sessions within date range", async () => {
    const repo = createMockRepo();
    const schedule = new ScheduleSession(repo);
    const getByRange = new GetSessionsByDateRange(repo);

    await schedule.execute({ patientId: "p1", date: new Date("2026-07-01"), duration: 50 });
    await schedule.execute({ patientId: "p1", date: new Date("2026-07-15"), duration: 50 });
    await schedule.execute({ patientId: "p2", date: new Date("2026-08-01"), duration: 50 });

    const from = new Date("2026-07-01");
    const to = new Date("2026-07-31");
    const result = await getByRange.execute(from, to);

    expect(result).toHaveLength(2);
  });
});

describe("MarkReminderSent", () => {
  it("stores when the reminder was sent", async () => {
    const { MarkReminderSent } = await import("../sessions/MarkReminderSent");
    const repo = createMockRepo();
    const s = await new ScheduleSession(repo).execute({ patientId: "p1", date: new Date(), duration: 50 });
    expect(s.reminderSentAt).toBeNull();
    const at = new Date(2026, 10, 11, 9, 30);
    await new MarkReminderSent(repo).execute(s.id, at);
    expect((await repo.findById(s.id))?.reminderSentAt).toEqual(at);
    await expect(new MarkReminderSent(repo).execute("nope")).rejects.toThrow("Session not found");
  });
});
