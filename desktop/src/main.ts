// Electron shell for Consientemente.
//
// The exported web app (packages/app/dist) is served from the privileged scheme
// app://consientemente. localStorage, and so the encrypted vault, belongs to that origin:
// NEVER change APP_ORIGIN or every installed copy would start with an empty vault.
//
// Also here: automatic backup files (written by the renderer through IPC) and auto-update from
// GitHub Releases with electron-updater.

import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } from "electron";
import { autoUpdater } from "electron-updater";
import * as fs from "fs";
import * as path from "path";
import { pathToFileURL } from "url";

const SCHEME = "app";
const APP_ORIGIN = `${SCHEME}://consientemente`;
const DEV_URL = "http://localhost:8081";
const isDev = !app.isPackaged;
const UPDATE_CHECK_MS = 4 * 60 * 60_000;
const BEFORE_QUIT_TIMEOUT_MS = 5_000;
const KEEP_BACKUPS = 30;
const BACKUP_NAME = /^[\w.-]+\.vault-backup$/;

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

let mainWindow: BrowserWindow | null = null;

// ---------- logging ----------

function log(...parts: unknown[]): void {
  const line = `${new Date().toISOString()} ${parts.map((p) => (p instanceof Error ? p.stack : String(p))).join(" ")}\n`;
  try {
    fs.appendFileSync(path.join(app.getPath("userData"), "consientemente.log"), line);
  } catch {}
  if (isDev) process.stdout.write(line);
}

// ---------- serving the web app ----------

function webRoot(): string {
  return app.isPackaged ? path.join(process.resourcesPath, "web") : path.join(__dirname, "..", "..", "packages", "app", "dist");
}

function serveWebApp(): void {
  const root = webRoot();
  protocol.handle(SCHEME, (request) => {
    const { pathname } = new URL(request.url);
    const file = path.normalize(path.join(root, decodeURIComponent(pathname)));
    const inside = file === root || file.startsWith(root + path.sep);
    // expo-router routes (/settings, /patients/123) are not files: serve the single-page index.
    const target = inside && fs.existsSync(file) && fs.statSync(file).isFile() ? file : path.join(root, "index.html");
    return net.fetch(pathToFileURL(target).toString());
  });
}

// ---------- links ----------

const EXTERNAL = /^(https?|mailto|tel|whatsapp):/i;

function isAppUrl(url: string): boolean {
  return url.startsWith(APP_ORIGIN + "/") || url === APP_ORIGIN || (isDev && url.startsWith(DEV_URL));
}

function openExternally(url: string): void {
  if (EXTERNAL.test(url)) shell.openExternal(url);
}

// ---------- window ----------

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 800,
    minHeight: 600,
    title: "Consientemente",
    backgroundColor: "#FAF6F0",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: isDev,
    },
  });
  mainWindow.setMenuBarVisibility(false);

  const contents = mainWindow.webContents;
  // Printing (receipts, recovery code) opens a blank window and writes into it; links go to the system browser.
  contents.setWindowOpenHandler(({ url }) => {
    if (url === "" || url === "about:blank") return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true } };
    openExternally(url);
    return { action: "deny" };
  });
  contents.on("will-navigate", (event, url) => {
    if (isAppUrl(url)) return;
    event.preventDefault();
    openExternally(url);
  });

  // Before closing: let the renderer write pending data and a last backup (bounded by a timeout).
  let readyToClose = false;
  mainWindow.on("close", (event) => {
    if (readyToClose) return;
    event.preventDefault();
    readyToClose = true;
    const timeout = new Promise((resolve) => setTimeout(resolve, BEFORE_QUIT_TIMEOUT_MS));
    const backup = contents.executeJavaScript("window.__consientementeBeforeQuit && window.__consientementeBeforeQuit()", true);
    Promise.race([backup, timeout])
      .catch((e) => log("before-quit backup failed:", e))
      .finally(() => mainWindow?.close());
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // `electron . --built` (npm run desktop:start) serves packages/app/dist like the installed app.
  if (isDev && !process.argv.includes("--built")) {
    mainWindow.loadURL(DEV_URL);
    contents.openDevTools({ mode: "detach" });
  } else {
    mainWindow.loadURL(`${APP_ORIGIN}/`);
  }
}

// ---------- automatic backups ----------

interface BackupConfig {
  folder: string;
}

const configPath = () => path.join(app.getPath("userData"), "backup-settings.json");

function readBackupConfig(): BackupConfig {
  try {
    const config = JSON.parse(fs.readFileSync(configPath(), "utf8"));
    if (typeof config.folder === "string" && config.folder) return config;
  } catch {}
  return { folder: path.join(app.getPath("documents"), "Consientemente", "Copias de seguridad") };
}

function backupFiles(folder: string) {
  if (!fs.existsSync(folder)) return [];
  return fs
    .readdirSync(folder)
    .filter((name) => BACKUP_NAME.test(name))
    .map((name) => {
      const stat = fs.statSync(path.join(folder, name));
      return { name, modifiedAt: stat.mtime.toISOString(), size: stat.size, mtime: stat.mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime)
    .map(({ mtime, ...file }) => file);
}

function backupInfo() {
  const { folder } = readBackupConfig();
  return { folder, files: backupFiles(folder) };
}

function checkedPath(name: string): string {
  if (!BACKUP_NAME.test(name) || path.basename(name) !== name) throw new Error(`Invalid backup name: ${name}`);
  return path.join(readBackupConfig().folder, name);
}

function registerBackupIpc(): void {
  ipcMain.handle("backups:info", () => backupInfo());
  ipcMain.handle("backups:write", (_e, name: string, text: string) => {
    const file = checkedPath(name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // Write then rename, so a crash never leaves a half-written backup under the real name.
    fs.writeFileSync(file + ".tmp", text, "utf8");
    fs.renameSync(file + ".tmp", file);
    for (const old of backupFiles(path.dirname(file)).slice(KEEP_BACKUPS)) fs.rmSync(path.join(path.dirname(file), old.name));
    log("backup written:", file);
  });
  ipcMain.handle("backups:read", (_e, name: string) => fs.readFileSync(checkedPath(name), "utf8"));
  ipcMain.handle("backups:openFolder", async () => {
    const { folder } = readBackupConfig();
    fs.mkdirSync(folder, { recursive: true });
    await shell.openPath(folder);
  });
  ipcMain.handle("backups:chooseFolder", async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      defaultPath: readBackupConfig().folder,
      properties: ["openDirectory", "createDirectory"],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    fs.writeFileSync(configPath(), JSON.stringify({ folder: result.filePaths[0] }));
    return backupInfo();
  });
  ipcMain.on("app:version", (event) => {
    event.returnValue = app.getVersion();
  });
}

// ---------- auto-update ----------

type UpdateStatus =
  | { state: "available"; version: string }
  | { state: "downloading"; percent: number }
  | { state: "downloaded"; version: string }
  | { state: "error"; message: string };

let lastUpdateStatus: UpdateStatus | null = null;

function sendUpdateStatus(status: UpdateStatus): void {
  lastUpdateStatus = status;
  mainWindow?.webContents.send("updates:status", status);
}

function setUpUpdates(): void {
  ipcMain.handle("updates:last", () => lastUpdateStatus);
  ipcMain.handle("updates:install", () => {
    // Closing the window runs the before-quit backup; then the downloaded installer runs.
    autoUpdater.quitAndInstall(true, true);
  });
  if (!app.isPackaged) return;

  autoUpdater.logger = { info: (m) => log("[updater]", m), warn: (m) => log("[updater] WARN", m), error: (m) => log("[updater] ERROR", m) };
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("update-available", (info) => sendUpdateStatus({ state: "available", version: info.version }));
  autoUpdater.on("download-progress", (p) => sendUpdateStatus({ state: "downloading", percent: Math.round(p.percent) }));
  autoUpdater.on("update-downloaded", (info) => sendUpdateStatus({ state: "downloaded", version: info.version }));
  autoUpdater.on("error", (e) => sendUpdateStatus({ state: "error", message: e?.message ?? String(e) }));

  const check = () => autoUpdater.checkForUpdates().catch((e) => log("update check failed:", e));
  check();
  setInterval(check, UPDATE_CHECK_MS);
}

// ---------- lifecycle ----------

// Two windows writing the same encrypted data would overwrite each other: allow one instance.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    log(`start v${app.getVersion()}`);
    serveWebApp();
    registerBackupIpc();
    createWindow();
    setUpUpdates();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("activate", () => {
    if (mainWindow === null) createWindow();
  });
}
