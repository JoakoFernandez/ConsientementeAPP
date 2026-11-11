import { create } from "zustand";

export type Currency = "PYG" | "USD";

const STORAGE_KEY = "consientemente_currency";
const BIRTHDAYS_KEY = "consientemente_show_birthdays";

function readStored(key: string): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
  } catch {}
}

interface SettingsState {
  currency: Currency;
  showBirthdays: boolean;
  setCurrency: (c: Currency) => void;
  setShowBirthdays: (show: boolean) => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  currency: readStored(STORAGE_KEY) === "USD" ? "USD" : "PYG",
  showBirthdays: readStored(BIRTHDAYS_KEY) !== "false",
  setCurrency: (c) => {
    writeStored(STORAGE_KEY, c);
    set({ currency: c });
  },
  setShowBirthdays: (show) => {
    writeStored(BIRTHDAYS_KEY, String(show));
    set({ showBirthdays: show });
  },
}));
