import { ClinicalNoteRepository } from "../../domain/ports/ClinicalNoteRepository";

export class DeleteClinicalNote {
  constructor(private readonly repo: ClinicalNoteRepository) {}

  async execute(id: string): Promise<void> {
    await this.repo.delete(id);
  }
}
