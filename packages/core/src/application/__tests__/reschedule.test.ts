import { describe, it, expect, vi } from "vitest";
import { RescheduleSession } from "../sessions/RescheduleSession";
import { findOverlaps } from "../../domain/services/overlaps";
import { Session } from "../../domain/entities/Session";
import { SessionRepository } from "../../domain/ports/SessionRepository";
import { SessionStatus } from "../../domain/value-objects/SessionStatus";
import { CancelReason } from "../../domain/value-objects/CancelReason";

const at = (h: number, m = 0) => new Date(2026, 10, 12, h, m);
function session(id: string, start: Date, duration = 50, status = SessionStatus.CONFIRMED): Session {
  return { id, patientId: "p", date: start, duration, notes: "", status, cancelReason: null, typeId: null, fee: null, videoLink: "", reminderSentAt: new Date(), createdAt: new Date(), updatedAt: new Date() };
}

describe("findOverlaps", () => {
  const booked = [session("a", at(10)), session("b", at(11)), session("c", at(12), 50, SessionStatus.CANCELLED)];
  it("detects intersections and ignores touching ends, itself and cancelled sessions", () => {
    expect(findOverlaps({ date: at(10, 30), duration: 50 }, booked).map((s) => s.id)).toEqual(["a", "b"]);
    expect(findOverlaps({ date: at(10, 50), duration: 10 }, booked)).toEqual([]);
    expect(findOverlaps({ id: "a", date: at(10), duration: 50 }, booked)).toEqual([]);
    expect(findOverlaps({ date: at(12), duration: 50 }, booked)).toEqual([]);
  });
});

describe("RescheduleSession", () => {
  function repo(initial: Session[]): SessionRepository {
    const map = new Map(initial.map((s) => [s.id, s]));
    return { findById: vi.fn(async (id: string) => map.get(id) ?? null), save: vi.fn(async (s: Session) => { map.set(s.id, s); }) } as unknown as SessionRepository;
  }

  it("moves, asks for confirmation again and clears the reminder", async () => {
    const r = repo([session("a", at(10))]);
    const moved = await new RescheduleSession(r).execute("a", at(16, 30));
    expect(moved.date).toEqual(at(16, 30));
    expect(moved.status).toBe(SessionStatus.WAITING_CONFIRMATION);
    expect(moved.reminderSentAt).toBeNull();
  });

  it("refuses past/cancelled sessions", async () => {
    const r = repo([session("done", at(9), 50, SessionStatus.COMPLETED), session("x", at(9), 50, SessionStatus.CANCELLED)]);
    await expect(new RescheduleSession(r).execute("done", at(10))).rejects.toThrow("Only booked");
    await expect(new RescheduleSession(r).execute("x", at(10))).rejects.toThrow("Only booked");
  });
});

describe("RescheduleSession regular-slot placeholder", () => {
  function repo(initial: Session[]) {
    const map = new Map(initial.map((s) => [s.id, s]));
    const r = { findById: vi.fn(async (id: string) => map.get(id) ?? null), save: vi.fn(async (s: Session) => { map.set(s.id, s); }) } as unknown as SessionRepository;
    return { r, map };
  }

  it("leaves a hidden placeholder at the old regular slot", async () => {
    const { r, map } = repo([session("a", at(10))]);
    await new RescheduleSession(r).execute("a", at(17), undefined, { keepRegularSlot: true });
    const placeholder = [...map.values()].find((s) => s.id !== "a")!;
    expect(map.size).toBe(2);
    expect(placeholder).toMatchObject({ patientId: "p", date: at(10), status: SessionStatus.CANCELLED, cancelReason: CancelReason.RESCHEDULED });
    expect(map.get("a")?.date).toEqual(at(17));
  });

  it("leaves nothing behind by default or when the time does not change", async () => {
    const { r, map } = repo([session("a", at(10))]);
    await new RescheduleSession(r).execute("a", at(17));
    await new RescheduleSession(r).execute("a", at(17), 60, { keepRegularSlot: true });
    expect(map.size).toBe(1);
  });
});
