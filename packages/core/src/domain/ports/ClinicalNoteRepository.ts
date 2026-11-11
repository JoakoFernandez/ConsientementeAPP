import { ClinicalNote } from "../entities/ClinicalNote";

export interface ClinicalNoteRepository {
  findById(id: string): Promise<ClinicalNote | null>;
  findByPatientId(patientId: string): Promise<ClinicalNote[]>;
  save(note: ClinicalNote): Promise<void>;
  delete(id: string): Promise<void>;
}
