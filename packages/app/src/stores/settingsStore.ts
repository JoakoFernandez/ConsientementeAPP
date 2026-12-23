import { create } from "zustand";

export type Currency = "PYG" | "USD";
export type Appearance = "system" | "light" | "dark";

const STORAGE_KEY = "consientemente_currency";
const BIRTHDAYS_KEY = "consientemente_show_birthdays";
const LAST_BACKUP_KEY = "consientemente_last_backup";
const LAST_AUTO_BACKUP_KEY = "consientemente_last_auto_backup";
const AUTO_LOCK_KEY = "consientemente_auto_lock_minutes";
const APPEARANCE_KEY = "consientemente_appearance";
export const AUTO_LOCK_OPTIONS = [5, 15, 30, 60];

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
  /** When the last encrypted backup was exported (ISO), or null. */
  lastBackupAt: string | null;
  /** When the last automatic (desktop) snapshot was written (ISO), or null. */
  lastAutoBackupAt: string | null;
  /** Minutes without interaction before the encrypted data is locked. */
  autoLockMinutes: number;
  appearance: Appearance;
  setCurrency: (c: Currency) => void;
  setShowBirthdays: (show: boolean) => void;
  setLastBackupAt: (iso: string) => void;
  setLastAutoBackupAt: (iso: string) => void;
  setAutoLockMinutes: (minutes: number) => void;
  setAppearance: (appearance: Appearance) => void;
}

function readAppearance(): Appearance {
  const v = readStored(APPEARANCE_KEY);
  return v === "light" || v === "dark" ? v : "system";
}

export const useSettingsStore = create<SettingsState>((set) => ({
  currency: readStored(STORAGE_KEY) === "USD" ? "USD" : "PYG",
  showBirthdays: readStored(BIRTHDAYS_KEY) !== "false",
  lastBackupAt: readStored(LAST_BACKUP_KEY),
  lastAutoBackupAt: readStored(LAST_AUTO_BACKUP_KEY),
  autoLockMinutes: Number(readStored(AUTO_LOCK_KEY)) || 15,
  appearance: readAppearance(),
  setCurrency: (c) => {
    writeStored(STORAGE_KEY, c);
    set({ currency: c });
  },
  setShowBirthdays: (show) => {
    writeStored(BIRTHDAYS_KEY, String(show));
    set({ showBirthdays: show });
  },
  setLastBackupAt: (iso) => {
    writeStored(LAST_BACKUP_KEY, iso);
    set({ lastBackupAt: iso });
  },
  setLastAutoBackupAt: (iso) => {
    writeStored(LAST_AUTO_BACKUP_KEY, iso);
    set({ lastAutoBackupAt: iso });
  },
  setAppearance: (appearance) => {
    writeStored(APPEARANCE_KEY, appearance);
    set({ appearance });
  },
  setAutoLockMinutes: (minutes) => {
    writeStored(AUTO_LOCK_KEY, String(minutes));
    set({ autoLockMinutes: minutes });
  },
}));
