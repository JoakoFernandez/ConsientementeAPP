import { create } from "zustand";
import { ClinicalNote } from "@consientemente/core";
import { DeleteClinicalNote, ListPatientNotes, SaveClinicalNote } from "@consientemente/core";
import { createClinicalNoteRepository } from "../adapters/repositoryFactory";

const repo = createClinicalNoteRepository();
const saveUseCase = new SaveClinicalNote(repo);
const deleteUseCase = new DeleteClinicalNote(repo);
const listUseCase = new ListPatientNotes(repo);

interface ClinicalNoteState {
  /** Notes of the patient last loaded (newest first). */
  notes: ClinicalNote[];
  patientId: string | null;
  loadForPatient: (patientId: string) => Promise<ClinicalNote[]>;
  save: (input: Parameters<typeof saveUseCase.execute>[0]) => Promise<ClinicalNote>;
  remove: (id: string) => Promise<void>;
}

export const useClinicalNoteStore = create<ClinicalNoteState>((set, get) => ({
  notes: [],
  patientId: null,
  loadForPatient: async (patientId) => {
    const notes = await listUseCase.execute(patientId);
    set({ notes, patientId });
    return notes;
  },
  save: async (input) => {
    const note = await saveUseCase.execute(input);
    if (get().patientId === note.patientId) await get().loadForPatient(note.patientId);
    return note;
  },
  remove: async (id) => {
    await deleteUseCase.execute(id);
    set((state) => ({ notes: state.notes.filter((n) => n.id !== id) }));
  },
}));
