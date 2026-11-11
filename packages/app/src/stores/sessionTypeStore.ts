import { create } from "zustand";
import { SessionType, SaveSessionType, ListSessionTypes } from "@consientemente/core";
import { createSessionTypeRepository } from "../adapters/repositoryFactory";
import { t } from "../i18n";

const repo = createSessionTypeRepository();
const saveUseCase = new SaveSessionType(repo);
const listUseCase = new ListSessionTypes(repo);

interface SessionTypeState {
  types: SessionType[];
  load: () => Promise<SessionType[]>;
  save: (input: Parameters<typeof saveUseCase.execute>[0]) => Promise<SessionType>;
}

export const useSessionTypeStore = create<SessionTypeState>((set, get) => ({
  types: [],
  load: async () => {
    let types = await listUseCase.execute();
    // First use: offer the usual types of a psychology practice (fee 0 = the patient's own fee).
    if (types.length === 0) {
      for (const seed of [
        { name: t("sessionType.seedIndividual"), duration: 50, fee: 0, isOnline: false },
        { name: t("sessionType.seedCouple"), duration: 60, fee: 0, isOnline: false },
        { name: t("sessionType.seedFamily"), duration: 75, fee: 0, isOnline: false },
        { name: t("sessionType.seedOnline"), duration: 50, fee: 0, isOnline: true },
      ]) {
        await saveUseCase.execute(seed);
      }
      types = await listUseCase.execute();
    }
    set({ types });
    return types;
  },
  save: async (input) => {
    const type = await saveUseCase.execute(input);
    set({ types: await listUseCase.execute() });
    return type;
  },
}));
