/*
 * fox-agent desktop shell.
 *
 * The app is a native window around the fox-agent gateway UI, backed by the
 * bundled `fox` binary: the shell starts `fox gateway` (which runs inside the
 * owner daemon and prints the entry URL), then loads that URL. Turns, sessions
 * and config are the daemon's — the same data the TUI and a browser see — so
 * the desktop app never keeps a second copy of anything.
 */
const { app, BrowserWindow, Menu, shell, dialog, session, ipcMain } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");

const DOCS_URL = "https://qqshi13.github.io/fox-agent/";
const WINDOW_BG = "#141414";

/** The fox binary shipped with the app (packaged resources/bin) or, in
 *  development, the repo's own bin/ next to desktop/. */
function foxBinary() {
  const name = process.platform === "win32" ? "fox.exe" : "fox";
  const base = app.isPackaged ? process.resourcesPath : path.join(__dirname, "..");
  return path.join(base, "bin", name);
}

/**
 * Run the bundled `fox` and capture its stdout until a URL shows up (or it
 * exits). `fox gateway --status` and `fox gateway` both print a URL on success;
 * both exit immediately, the listener stays up inside the owner daemon.
 */
function runFox(args, timeoutMs = 10_000) {
  return new Promise((resolve) => {
    const bin = foxBinary();
    if (!fs.existsSync(bin)) {
      resolve({ url: null, error: `bundled fox binary not found at ${bin}` });
      return;
    }
    let out = "";
    let err = "";
    let settled = false;
    const child = spawn(bin, args, {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
      finish({ url: null, error: `fox ${args.join(" ")} timed out after ${timeoutMs / 1000}s` });
    }, timeoutMs);
    child.stdout.on("data", (d) => {
      out += d.toString();
      // `--status` prints "gateway running at <url> (...)"; a start prints the
      // bare URL. Both carry a single http(s) URL.
      const m = /https?:\/\/\S+/.exec(out);
      if (m) finish({ url: m[0].trim(), error: null });
    });
    child.stderr.on("data", (d) => {
      err += d.toString();
    });
    child.on("error", (e) => finish({ url: null, error: e.message }));
    child.on("exit", (code) => {
      if (settled) return;
      const m = /https?:\/\/\S+/.exec(out);
      if (m) {
        finish({ url: m[0].trim(), error: null });
        return;
      }
      const detail = (err || out).trim();
      finish({
        url: null,
        error: detail || `fox ${args.join(" ")} exited with code ${code}`,
      });
    });
  });
}

/**
 * Make sure a gateway is listening and get its entry URL.
 *
 * Reuse one that is already up (a TUI session or an earlier launch may have
 * started it); otherwise start one on a free port — the desktop app must not
 * collide with, or steal, the port a user's own `fox gateway` is bound to.
 */
async function startGateway() {
  const status = await runFox(["gateway", "--status"]);
  if (status.url) return status.url;
  const started = await runFox(["gateway", "--port", "0"]);
  if (!started.url) throw new Error(started.error || status.error || "gateway did not start");
  return started.url;
}

function buildMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    {
      label: "File",
      submenu: [
        isMac ? { role: "close" } : { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Help",
      submenu: [
        {
          label: "fox-agent docs",
          click: () => shell.openExternal(DOCS_URL),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

let mainWindow = null;
let gatewayOrigin = null;

async function openMainWindow(url) {
  gatewayOrigin = new URL(url).origin;
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = new BrowserWindow({
      width: 1280,
      height: 840,
      minWidth: 960,
      minHeight: 620,
      backgroundColor: WINDOW_BG,
      show: false,
      title: "fox-agent",
      icon: path.join(__dirname, "icon.png"),
      autoHideMenuBar: process.platform !== "darwin",
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    mainWindow.once("ready-to-show", () => mainWindow.show());
    mainWindow.on("closed", () => {
      mainWindow = null;
    });
    // Links a transcript mentions open in the real browser, never in the app
    // window (the window is the app's single page).
    mainWindow.webContents.setWindowOpenHandler(({ url: target }) => {
      if (/^https?:/i.test(target)) shell.openExternal(target);
      return { action: "deny" };
    });
    mainWindow.webContents.on("will-navigate", (event, target) => {
      let ok = false;
      try {
        ok = new URL(target).origin === gatewayOrigin;
      } catch {}
      if (!ok) {
        event.preventDefault();
        if (/^https?:/i.test(target)) shell.openExternal(target);
      }
    });
    // A desktop window is not a web page: dragging a selection across the
    // transcript feels like a text editor, not an app. The page is the same
    // one the browser serves, so the lock is injected here rather than in
    // ui.css — browser users keep selection (and its copy path). Inputs stay
    // selectable: the composer needs it to edit what you typed.
    mainWindow.webContents.on("did-finish-load", () => {
      mainWindow.webContents.insertCSS(`
        html, body { user-select: none; -webkit-user-select: none; }
        input, textarea, [contenteditable="true"] {
          user-select: text; -webkit-user-select: text;
        }
      `);
    });
  }
  await mainWindow.loadURL(url);
  mainWindow.show();
}

async function launch() {
  try {
    const url = await startGateway();
    await openMainWindow(url);
  } catch (e) {
    const message = e && e.message ? e.message : String(e);
    const { response } = await dialog.showMessageBox({
      type: "error",
      title: "fox-agent",
      message: "fox-agent could not start the gateway",
      detail: message,
      buttons: ["Retry", "Quit"],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) {
      await launch();
    } else {
      app.quit();
    }
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    // Settings → "Show config file": reveal the daemon's global config in the
    // OS file manager. Only an existing file is revealed — the path comes from
    // the page, so nothing else is opened.
    ipcMain.on("fox:show-config", (_ev, p) => {
      const file = typeof p === "string" ? p : "";
      if (!file) return;
      try {
        if (fs.existsSync(file)) shell.showItemInFolder(file);
      } catch {}
    });
    if (process.platform === "win32") app.setAppUserModelId("dev.qqshi13.foxagent");
    // Only notifications are granted; the page has no business asking for
    // camera, mic or geolocation.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
      cb(permission === "notifications");
    });
    buildMenu();
    await launch();

    app.on("activate", () => {
      if (!mainWindow) launch();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
