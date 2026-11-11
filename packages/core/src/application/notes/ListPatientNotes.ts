import { ClinicalNote } from "../../domain/entities/ClinicalNote";
import { ClinicalNoteRepository } from "../../domain/ports/ClinicalNoteRepository";

export class ListPatientNotes {
  constructor(private readonly repo: ClinicalNoteRepository) {}

  /** Newest first. */
  async execute(patientId: string): Promise<ClinicalNote[]> {
    const notes = await this.repo.findByPatientId(patientId);
    return notes.sort((a, b) => b.date.getTime() - a.date.getTime());
  }
}
