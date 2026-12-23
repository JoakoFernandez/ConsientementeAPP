import { create } from "zustand";
import { Patient } from "@consientemente/core";
import { RegisterPatient, UpdatePatient, DeletePatient, GetPatient, ListPatients } from "@consientemente/core";
import { createPatientRepository } from "../adapters/repositoryFactory";

const repo = createPatientRepository();
const registerUseCase = new RegisterPatient(repo);
const updateUseCase = new UpdatePatient(repo);
const deleteUseCase = new DeletePatient(repo);
const getUseCase = new GetPatient(repo);
const listUseCase = new ListPatients(repo);

interface PatientState {
  patients: Patient[];
  loading: boolean;
  load: () => Promise<void>;
  search: (query: string) => Promise<void>;
  getById: (id: string) => Promise<Patient | null>;
  create: (input: Parameters<typeof registerUseCase.execute>[0]) => Promise<Patient>;
  update: (input: Parameters<typeof updateUseCase.execute>[0]) => Promise<Patient>;
  remove: (id: string) => Promise<void>;
}

// Only the latest load/search may replace the shared list (debounced search vs. focus reloads).
let lastLoad = 0;
const byName = (a: Patient, b: Patient) => a.name.localeCompare(b.name);

export const usePatientStore = create<PatientState>((set) => ({
  patients: [],
  loading: false,
  load: async () => {
    const token = ++lastLoad;
    set({ loading: true });
    try {
      const patients = await listUseCase.execute();
      if (token === lastLoad) set({ patients });
    } finally {
      if (token === lastLoad) set({ loading: false });
    }
  },
  search: async (query: string) => {
    const token = ++lastLoad;
    const patients = await listUseCase.execute(query.trim() ? { search: query } : undefined);
    if (token === lastLoad) set({ patients, loading: false });
  },
  getById: async (id: string) => getUseCase.execute(id),
  create: async (input) => {
    const patient = await registerUseCase.execute(input);
    set((state) => ({ patients: [...state.patients, patient].sort(byName) }));
    return patient;
  },
  update: async (input) => {
    const patient = await updateUseCase.execute(input);
    set((state) => ({
      patients: state.patients.map((p) => (p.id === input.id ? patient : p)).filter((p) => p.isActive),
    }));
    return patient;
  },
  remove: async (id: string) => {
    await deleteUseCase.execute(id);
    set((state) => ({ patients: state.patients.filter((p) => p.id !== id) }));
  },
}));
