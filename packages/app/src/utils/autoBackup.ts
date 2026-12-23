// Automatic backups (desktop only): once a day, on demand, and when the window closes, the encrypted
// vault is copied as a snapshot file into the backup folder chosen in Settings. No password is
// needed or stored; a snapshot opens with the password in use when it was taken, or the recovery code.

import { exportVaultSnapshot, importVaultSnapshot, parseVaultSnapshot, vaultExists, flush } from "../adapters/localStorage/vault";
import { useSettingsStore } from "../stores/settingsStore";
import { getDesktop } from "./desktop";
import { toDateKey } from "./date";

export const SNAPSHOT_EXTENSION = ".vault-backup";
const DAILY_PREFIX = "consientemente-";

function stamp(date: Date): string {
  return `${toDateKey(date)}_${String(date.getHours()).padStart(2, "0")}${String(date.getMinutes()).padStart(2, "0")}`;
}

/** Writes a snapshot named `consientemente-<suffix>.vault-backup`. Returns the file name. */
async function writeSnapshot(suffix: string): Promise<string> {
  const desktop = getDesktop();
  if (!desktop) throw new Error("NOT_DESKTOP");
  const name = `${DAILY_PREFIX}${suffix}${SNAPSHOT_EXTENSION}`;
  await desktop.backups.write(name, await exportVaultSnapshot());
  const now = new Date().toISOString();
  useSettingsStore.getState().setLastBackupAt(now);
  useSettingsStore.getState().setLastAutoBackupAt(now);
  return name;
}

/** Today's snapshot, overwritten during the day so it always holds the latest data. */
export async function backupNow(): Promise<string> {
  return writeSnapshot(toDateKey(new Date()));
}

/** Runs the daily backup if none was written today. Never throws (logs instead). */
export async function runAutoBackupIfDue(): Promise<void> {
  if (!getDesktop() || !vaultExists()) return;
  // Its own date: a manual password-protected export must not skip the day's automatic snapshot.
  const last = useSettingsStore.getState().lastAutoBackupAt;
  if (last && toDateKey(new Date(last)) === toDateKey(new Date())) return;
  try {
    await backupNow();
  } catch (e) {
    console.error("auto backup failed:", e);
  }
}

/** Called by the desktop shell before the window closes or an update installs. */
export async function backupBeforeQuit(): Promise<void> {
  await flush();
  if (!getDesktop() || !vaultExists()) return;
  try {
    await backupNow();
  } catch (e) {
    console.error("backup before quit failed:", e);
  }
}

/**
 * Replaces all stored data with a snapshot file. On desktop the current data is first saved as a
 * "before-restore" snapshot so the restore can be undone. The page must be reloaded afterwards.
 * Throws "NOT_A_SNAPSHOT" if the file is not a snapshot.
 */
export async function restoreSnapshot(fileText: string): Promise<void> {
  const snapshot = parseVaultSnapshot(fileText);
  if (getDesktop() && vaultExists()) await writeSnapshot(`before-restore-${stamp(new Date())}`);
  await importVaultSnapshot(snapshot);
}
