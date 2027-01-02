/*
 * Minimal preload. The gateway UI talks to the daemon over its own HTTP/WS
 * transport (loaded from the gateway origin), so the shell exposes no bridge —
 * only read-only identity so the page can tell it is running in the desktop
 * app. Deliberately NOT `window.FoxDesktop`: that hook switches the transport
 * to a native IPC bridge this shell does not implement.
 */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("foxDesktopInfo", {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
  /** Reveal a file (the global config) in the OS file manager. */
  showConfig: (path) => ipcRenderer.send("fox:show-config", String(path || "")),
});
