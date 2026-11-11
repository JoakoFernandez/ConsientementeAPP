import { describe, it, expect, vi } from "vitest";
import { SaveClinicalNote } from "../notes/SaveClinicalNote";
import { DeleteClinicalNote } from "../notes/DeleteClinicalNote";
import { ListPatientNotes } from "../notes/ListPatientNotes";
import { ClinicalNote } from "../../domain/entities/ClinicalNote";
import { ClinicalNoteRepository } from "../../domain/ports/ClinicalNoteRepository";
import { NoteTemplate } from "../../domain/value-objects/NoteTemplate";

function repo(): ClinicalNoteRepository {
  const notes = new Map<string, ClinicalNote>();
  return {
    findById: vi.fn(async (id: string) => notes.get(id) ?? null),
    findByPatientId: vi.fn(async (pid: string) => [...notes.values()].filter((n) => n.patientId === pid)),
    save: vi.fn(async (n: ClinicalNote) => { notes.set(n.id, n); }),
    delete: vi.fn(async (id: string) => { notes.delete(id); }),
  };
}

describe("clinical notes", () => {
  it("creates, edits (keeping createdAt), lists newest first and deletes", async () => {
    const r = repo();
    const save = new SaveClinicalNote(r);
    const first = await save.execute({ patientId: "p1", sessionId: "s1", date: new Date(2026, 9, 1), template: NoteTemplate.FIRST_INTERVIEW, content: " Motivo: ansiedad " });
    expect(first.content).toBe("Motivo: ansiedad");
    expect(first.sessionId).toBe("s1");
    const second = await save.execute({ patientId: "p1", date: new Date(2026, 10, 1), template: NoteTemplate.PROGRESS_SOAP, content: "S: mejor" });
    await save.execute({ patientId: "p2", date: new Date(), template: NoteTemplate.FREE, content: "otro paciente" });

    const edited = await save.execute({ id: first.id, patientId: "p1", sessionId: "s1", date: first.date, template: first.template, content: "Motivo: ansiedad y sueño" });
    expect(edited.id).toBe(first.id);
    expect(edited.createdAt).toEqual(first.createdAt);

    const list = await new ListPatientNotes(r).execute("p1");
    expect(list.map((n) => n.id)).toEqual([second.id, first.id]);
    await new DeleteClinicalNote(r).execute(second.id);
    expect(await new ListPatientNotes(r).execute("p1")).toHaveLength(1);
  });

  it("rejects empty notes and unknown ids", async () => {
    const save = new SaveClinicalNote(repo());
    await expect(save.execute({ patientId: "p1", date: new Date(), template: NoteTemplate.FREE, content: "   " })).rejects.toThrow("empty");
    await expect(save.execute({ id: "nope", patientId: "p1", date: new Date(), template: NoteTemplate.FREE, content: "x" })).rejects.toThrow("not found");
  });
});
