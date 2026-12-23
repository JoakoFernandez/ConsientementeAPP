import { create } from "zustand";
import { ClinicProfile } from "@consientemente/core";
import { GetClinicProfile, SaveClinicProfile, UpdateClinicSettings, ClinicSettingsInput } from "@consientemente/core";
import { createClinicProfileRepository } from "../adapters/repositoryFactory";

const repo = createClinicProfileRepository();
const getUseCase = new GetClinicProfile(repo);
const saveUseCase = new SaveClinicProfile(repo);
const settingsUseCase = new UpdateClinicSettings(repo);

interface ClinicState {
  profile: ClinicProfile | null;
  loading: boolean;
  load: () => Promise<void>;
  save: (input: { clinicName: string; psychologistName?: string }) => Promise<ClinicProfile>;
  updateSettings: (input: ClinicSettingsInput) => Promise<ClinicProfile>;
}

export const useClinicStore = create<ClinicState>((set) => ({
  profile: null,
  loading: true,
  load: async () => {
    try {
      set({ profile: await getUseCase.execute() });
    } finally {
      set({ loading: false });
    }
  },
  save: async (input) => {
    const profile = await saveUseCase.execute(input);
    set({ profile });
    return profile;
  },
  updateSettings: async (input) => {
    const profile = await settingsUseCase.execute(input);
    set({ profile });
    return profile;
  },
}));