import { ClinicalNote } from "../../domain/entities/ClinicalNote";
import { ClinicalNoteRepository } from "../../domain/ports/ClinicalNoteRepository";
import { NoteTemplate } from "../../domain/value-objects/NoteTemplate";
import { newId } from "../../utils/uuid";

export interface SaveClinicalNoteInput {
  /** Omit to create a new note. */
  id?: string;
  patientId: string;
  sessionId?: string | null;
  date: Date;
  template: NoteTemplate;
  content: string;
}

export class SaveClinicalNote {
  constructor(private readonly repo: ClinicalNoteRepository) {}

  async execute(input: SaveClinicalNoteInput): Promise<ClinicalNote> {
    const content = input.content.trim();
    if (!content) throw new Error("Note is empty");
    const now = new Date();
    const existing = input.id ? await this.repo.findById(input.id) : null;
    if (input.id && !existing) throw new Error("Note not found");
    const note: ClinicalNote = {
      id: existing?.id ?? newId(),
      patientId: input.patientId,
      sessionId: input.sessionId ?? null,
      date: input.date,
      template: input.template,
      content,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await this.repo.save(note);
    return note;
  }
}
