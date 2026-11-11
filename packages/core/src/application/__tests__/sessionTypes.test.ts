import { describe, it, expect, vi } from "vitest";
import { SaveSessionType } from "../sessionTypes/SaveSessionType";
import { ListSessionTypes } from "../sessionTypes/ListSessionTypes";
import { ScheduleSession } from "../sessions/ScheduleSession";
import { SessionType } from "../../domain/entities/SessionType";
import { SessionTypeRepository } from "../../domain/ports/SessionTypeRepository";
import { SessionRepository } from "../../domain/ports/SessionRepository";

function repo(): SessionTypeRepository {
  const items = new Map<string, SessionType>();
  return {
    findAll: vi.fn(async () => [...items.values()]),
    findById: vi.fn(async (id: string) => items.get(id) ?? null),
    save: vi.fn(async (t: SessionType) => { items.set(t.id, t); }),
  };
}

describe("session types", () => {
  it("creates, edits, deactivates and lists active first", async () => {
    const r = repo();
    const save = new SaveSessionType(r);
    const ind = await save.execute({ name: " Individual ", duration: 50, fee: 0, isOnline: false });
    const online = await save.execute({ name: "Online", duration: 50, fee: 120000, isOnline: true });
    expect(ind.name).toBe("Individual");
    await save.execute({ id: ind.id, name: "Individual", duration: 50, fee: 0, isOnline: false, isActive: false });
    const list = await new ListSessionTypes(r).execute();
    expect(list.map((t) => [t.name, t.isActive])).toEqual([["Online", true], ["Individual", false]]);
    expect(online.isOnline).toBe(true);
  });

  it("validates name, duration and fee", async () => {
    const save = new SaveSessionType(repo());
    await expect(save.execute({ name: " ", duration: 50, fee: 0, isOnline: false })).rejects.toThrow("Name");
    await expect(save.execute({ name: "X", duration: 2, fee: 0, isOnline: false })).rejects.toThrow("duration");
    await expect(save.execute({ name: "X", duration: 50, fee: -1, isOnline: false })).rejects.toThrow("fee");
  });

  it("stores type, fee and link on scheduled sessions", async () => {
    const saved: any[] = [];
    const sessionRepo = { save: async (s: any) => { saved.push(s); } } as unknown as SessionRepository;
    const s = await new ScheduleSession(sessionRepo).execute({
      patientId: "p", date: new Date(), duration: 60, typeId: "t-couple", fee: 200000, videoLink: " https://meet.example/abc ",
    });
    expect(s).toMatchObject({ typeId: "t-couple", fee: 200000, videoLink: "https://meet.example/abc" });
    const plain = await new ScheduleSession(sessionRepo).execute({ patientId: "p", date: new Date(), duration: 50 });
    expect(plain).toMatchObject({ typeId: null, fee: null, videoLink: "" });
  });
});
