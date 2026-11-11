import { create } from "zustand";
import { CalendarException } from "@consientemente/core";
import { AddCalendarException, DeleteCalendarException, ListCalendarExceptions } from "@consientemente/core";
import { createCalendarExceptionRepository } from "../adapters/repositoryFactory";

const repo = createCalendarExceptionRepository();
const addUseCase = new AddCalendarException(repo);
const deleteUseCase = new DeleteCalendarException(repo);
const listUseCase = new ListCalendarExceptions(repo);

interface CalendarExceptionState {
  exceptions: CalendarException[];
  load: () => Promise<void>;
  add: (input: Parameters<typeof addUseCase.execute>[0]) => Promise<CalendarException>;
  remove: (id: string) => Promise<void>;
}

export const useCalendarExceptionStore = create<CalendarExceptionState>((set) => ({
  exceptions: [],
  load: async () => {
    const exceptions = await listUseCase.execute();
    set({ exceptions });
  },
  add: async (input) => {
    const exception = await addUseCase.execute(input);
    set({ exceptions: await listUseCase.execute() });
    return exception;
  },
  remove: async (id: string) => {
    await deleteUseCase.execute(id);
    set((state) => ({ exceptions: state.exceptions.filter((e) => e.id !== id) }));
  },
}));
