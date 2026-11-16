// Exposes a small, explicit API to the web app as `window.consientementeDesktop`
// (typed on the app side in packages/app/src/utils/desktop.ts).

import { contextBridge, ipcRenderer, IpcRendererEvent } from "electron";

contextBridge.exposeInMainWorld("consientementeDesktop", {
  version: ipcRenderer.sendSync("app:version") as string,
  backups: {
    info: () => ipcRenderer.invoke("backups:info"),
    write: (name: string, text: string) => ipcRenderer.invoke("backups:write", name, text),
    read: (name: string) => ipcRenderer.invoke("backups:read", name),
    openFolder: () => ipcRenderer.invoke("backups:openFolder"),
    chooseFolder: () => ipcRenderer.invoke("backups:chooseFolder"),
  },
  updates: {
    onStatus: (listener: (status: unknown) => void) => {
      const handler = (_e: IpcRendererEvent, status: unknown) => listener(status);
      ipcRenderer.on("updates:status", handler);
      // An update may have finished downloading before the page subscribed.
      ipcRenderer.invoke("updates:last").then((status) => status && listener(status));
      return () => {
        ipcRenderer.removeListener("updates:status", handler);
      };
    },
    install: () => ipcRenderer.invoke("updates:install"),
  },
});
