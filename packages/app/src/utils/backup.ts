import { ExportBackup, ImportBackup, validateBackupData } from "@consientemente/core";
import { createBackupPort } from "../adapters/repositoryFactory";
import { decryptText, encryptText, isCryptoAvailable } from "./crypto";
import { toDateKey } from "./date";

const port = createBackupPort();

export function isBackupSupported(): boolean {
  return port !== null && isCryptoAvailable() && typeof document !== "undefined";
}

/** Encrypts all data with `password` and downloads it. Returns the file name. */
export async function exportEncryptedBackup(password: string): Promise<string> {
  const data = await new ExportBackup(port!).execute();
  const fileText = await encryptText(JSON.stringify(data), password);
  const name = `consientemente-${toDateKey(new Date())}.backup`;
  const url = URL.createObjectURL(new Blob([fileText], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return name;
}

/** Opens the browser file picker and resolves with the chosen file's text (null if cancelled). */
export function pickBackupFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".backup,.vault-backup,application/json";
    input.onchange = async () => resolve(input.files?.[0] ? await input.files[0].text() : null);
    input.click();
  });
}

export interface DecryptedBackup {
  exportedAt: Date;
  counts: { patients: number; sessions: number; payments: number };
  restore: () => Promise<void>;
}

/** Decrypts and validates a backup file; `restore()` then replaces all current data. */
export async function openEncryptedBackup(fileText: string, password: string): Promise<DecryptedBackup> {
  const data = validateBackupData(JSON.parse(await decryptText(fileText, password)));
  return {
    exportedAt: new Date(data.exportedAt),
    counts: {
      patients: data.tables.patients.length,
      sessions: data.tables.sessions.length,
      payments: data.tables.payments.length,
    },
    restore: async () => {
      await new ImportBackup(port!).execute(data);
    },
  };
}
