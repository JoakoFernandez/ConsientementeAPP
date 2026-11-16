// Bridge to the Electron shell (desktop/src/preload.ts). Absent on the web and native builds.

export interface BackupFolderInfo {
  folder: string;
  files: { name: string; modifiedAt: string; size: number }[];
}

export type UpdateStatus =
  | { state: "available"; version: string }
  | { state: "downloading"; percent: number }
  | { state: "downloaded"; version: string }
  | { state: "error"; message: string };

export interface DesktopBridge {
  version: string;
  backups: {
    info(): Promise<BackupFolderInfo>;
    write(name: string, text: string): Promise<void>;
    read(name: string): Promise<string>;
    openFolder(): Promise<void>;
    chooseFolder(): Promise<BackupFolderInfo | null>;
  };
  updates: {
    /** Returns an unsubscribe function. */
    onStatus(listener: (status: UpdateStatus) => void): () => void;
    install(): Promise<void>;
  };
}

export function getDesktop(): DesktopBridge | null {
  return (typeof window !== "undefined" && (window as any).consientementeDesktop) || null;
}

export function isDesktop(): boolean {
  return getDesktop() !== null;
}
