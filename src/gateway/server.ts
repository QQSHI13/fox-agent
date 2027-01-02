/**
 * The web gateway server — runs INSIDE the owner daemon process.
 *
 * Owns only HTTP + WebSocket transport and static asset serving. Every turn,
 * steer, abort, session read and slash command goes through `GatewayEngine`,
 * which uses the daemon's own `TurnOwner` and shared turn queue.
 */
import type { ServerWebSocket } from "bun";
import { timingSafeEqual } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { extname, join, sep } from "node:path";
import uiHtmlText from "./assets/ui.html.txt" with { type: "text" };
import uiCssText from "./assets/ui.css.txt" with { type: "text" };
import uiJsText from "./assets/ui.js.txt" with { type: "text" };
import mdJsText from "./assets/md.js.txt" with { type: "text" };
import transportJsText from "./assets/transport.js.txt" with { type: "text" };
import swJsText from "./assets/sw.js.txt" with { type: "text" };
import { VERSION } from "../core/version.ts";
import { themeNames } from "../tui/themes.ts";
import type { GatewayConfig, Config } from "../core/config.ts";
import type { GatewayBridge, GatewayController, GatewayStatus } from "./types.ts";
import { GatewayEngine } from "./engine.ts";
import { mediaBlob } from "./transcript.ts";
import { workspaceInfo, workspaceDiff, workspaceTree } from "./workspace.ts";
import { activePlugins } from "../plugins/load.ts";
import { chatModeOf } from "../core/modes.ts";
import { effectiveAuthToken, isLoopbackHost, persistedGatewayToken } from "./token.ts";

export interface GatewayHandle {
  port: number;
  hostname: string;
  /** Bare base URL (`http://host:port`). */
  url: string;
  /** URL to open in a browser — carries the token once when auth is on. */
  entryUrl: string;
  clients(): number;
  stop(): Promise<void>;
}

interface WsClientData {
  id: number;
  sessions: Set<string>;
}

const MIME = {
  html: "text/html; charset=utf-8",
  js: "application/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
} as const;

/** Content type for a uiDir file, by extension; octet-stream for anything else. */
const EXT_MIME: Record<string, string> = {
  ".html": MIME.html,
  ".js": MIME.js,
  ".mjs": MIME.js,
  ".css": MIME.css,
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};
function extensionMime(path: string): string {
  return EXT_MIME[extname(path).toLowerCase()] ?? "application/octet-stream";
}

/** Mimes a media blob may be served with; anything else is octet-stream. */
function safeMediaMime(mime: string): string {
  const m = mime.trim().toLowerCase();
  if (
    /^image\/(png|jpeg|webp|gif|avif|bmp)$/.test(m) ||
    /^audio\/[a-z0-9.+-]+$/.test(m) ||
    /^video\/(mp4|webm|ogg|quicktime)$/.test(m) ||
    m === "application/pdf"
  )
    return mime;
  return "application/octet-stream";
}

/**
 * Assets are embedded into the binary at build time (`with { type: "text" }`),
 * so a compiled `fox` has no disk dependency for the gateway UI.
 */
const MANIFEST = JSON.stringify({
  name: "fox-agent",
  short_name: "fox",
  description: "fox-agent web UI — connected to the local owner daemon",
  start_url: "/",
  display: "standalone",
  background_color: "#141414",
  theme_color: "#141414",
  icons: [
    { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" },
  ],
});

const LOGO_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><rect width="64" height="64" rx="14" fill="#141414"/><g transform="translate(10 22) scale(2.2)" shape-rendering="crispEdges"><defs><linearGradient id="g" x1="0" y1="0" x2="20" y2="3.2" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFC24A"/><stop offset="1" stop-color="#A8330C"/></linearGradient></defs><g fill="url(#g)"><rect x="0" y="0" width="6" height="1"/><rect x="8" y="0" width="4" height="1"/><rect x="14" y="0" width="2" height="1"/><rect x="18" y="0" width="2" height="1"/><rect x="0" y="1" width="2" height="1"/><rect x="7" y="1" width="2" height="1"/><rect x="11" y="1" width="2" height="1"/><rect x="14" y="1" width="2" height="1"/><rect x="18" y="1" width="2" height="1"/><rect x="0" y="2" width="2" height="1"/><rect x="7" y="2" width="2" height="1"/><rect x="11" y="2" width="2" height="1"/><rect x="15" y="2" width="4" height="1"/><rect x="0" y="3" width="5" height="1"/><rect x="7" y="3" width="2" height="1"/><rect x="11" y="3" width="2" height="1"/><rect x="16" y="3" width="2" height="1"/><rect x="0" y="4" width="2" height="1"/><rect x="7" y="4" width="2" height="1"/><rect x="11" y="4" width="2" height="1"/><rect x="15" y="4" width="4" height="1"/><rect x="0" y="5" width="2" height="1"/><rect x="7" y="5" width="2" height="1"/><rect x="11" y="5" width="2" height="1"/><rect x="14" y="5" width="2" height="1"/><rect x="18" y="5" width="2" height="1"/><rect x="0" y="6" width="2" height="1"/><rect x="8" y="6" width="4" height="1"/><rect x="14" y="6" width="2" height="1"/><rect x="18" y="6" width="2" height="1"/></g></g></svg>`;

const ASSETS: Record<string, string> = {
  "ui.html": uiHtmlText as unknown as string,
  "ui.css": uiCssText as unknown as string,
  "ui.js": uiJsText as unknown as string,
  "markdown.js": mdJsText as unknown as string,
  "transport.js": transportJsText as unknown as string,
  "sw.js": swJsText as unknown as string,
  "manifest.webmanifest": MANIFEST,
  "icon.svg": LOGO_ICON_SVG,
};

export interface CreateGatewayServerOptions {
  bridge: GatewayBridge;
  port?: number;
  hostname?: string;
  /** Explicit token. When omitted AND `getAuthToken` returns undefined, the
   *  persisted default token (gateway-token, 0600) is required — auth is ON by
   *  default. Pass `noAuth: true` to opt out (loopback only). */
  authToken?: string;
  /** Live token accessor — a rotated token applies without a restart. */
  getAuthToken?: () => string | undefined;
  /** Explicit opt-out of authentication (loopback bind only). */
  noAuth?: boolean;
  /** Override UI assets directory (custom frontend without rebuilding fox). */
  uiDir?: string;
  /** Live accessor — when supplied, changes apply without restarting the listener. */
  getUiDir?: () => string | undefined;
}

/**
 * Self-describing RPC + event contract — also served over HTTP at
 * `/api/capabilities` and in the WebSocket `hello` frame so alternate UIs
 * (custom uiDir, PWA, Tauri, Electron, third-party web apps) can discover
 * every method and push event the daemon exposes without reading source.
 */
export const GATEWAY_PROTOCOL = {
  version: 2,
  methods: [
    "ping",
    "sessions.list", "sessions.folders", "sessions.create", "sessions.get", "sessions.transcript",
    "sessions.rename", "sessions.fork", "sessions.delete",
    "sessions.subscribe", "sessions.unsubscribe", "session.mode",
    "turn.send", "turn.steer", "turn.withdraw", "turn.abort",
    "status.get", "usage.get", "models.list",
    "workspace.info", "workspace.diff", "workspace.tree",
    "themes.catalog", "files.at",
    "settings.get", "settings.set",
    "command.list", "command.complete", "command.run",
    "prompt.answer", "prompt.cancel",
    "session.effort",
    "context.apply", "context.undo", "context.redo", "context.ops",
    "context.view", "context.prune",
    "plugins.list", "plugins.call",
  ],
  httpRoutes: [
    "GET /health", "GET /api/health",
    "OPTIONS *",
    "GET /api/sessions", "POST /api/sessions",
    "GET /api/session/:id", "POST /api/session/:id/fork", "POST /api/session/:id/rename", "DELETE /api/session/:id",
    "GET /api/media/:sessionId/:hash",
    "GET /api/themes", "GET /api/settings", "POST /api/settings", "GET /api/plugins", "GET /api/capabilities",
    "GET|POST /plugin/:plugin/:path (plugin panels at /plugin/:plugin/:id.html)",
  ],
  pushEvents: [
    "hello", "agent", "agent.turn_end",
    "session.running", "session.steers", "session.storeChanged",
    "sessions.changed", "command.result", "ui.prompt", "ui.prompt_done", "notice",
    "shell.start", "shell.end", "plugin.<name>",
  ],
  agentEventTypes: [
    "user", "assistant", "reasoning", "text", "tool_start", "tool_output",
    "tool_end", "usage", "step", "retry", "child_tool", "warn", "steered", "done",
  ],
  transport: {
    wsPath: "/ws",
    bridgeScript: "/transport.js",
    auth:
      "Auth is on by default: a token from [gateway] authToken, or the persisted FOX_AGENT_HOME/gateway-token. Send it once on the WS URL (?token=), as `Authorization: Bearer`, or ?token= on the first request; the WS upgrade also sets an HttpOnly session cookie so subresources need no token.",
    note: "Use /transport.js (window.FoxTransport.create()) to run in browser, PWA, Tauri or Electron with zero transport changes.",
  },
};

export function createGatewayServer(opts: CreateGatewayServerOptions): Promise<GatewayHandle> {
  const { bridge } = opts;
  const engine = new GatewayEngine(bridge, {
    push: (sessionId, msg) => {
      for (const ws of serverWebSockets) {
        const data = ws.data as WsClientData;
        if (sessionId === undefined || data.sessions.has(sessionId)) {
          sendTo(ws, { push: true, ...msg });
        }
      }
    },
    pushClient: (clientId, msg) => {
      const ws = byClientId.get(clientId);
      if (ws) sendTo(ws, { push: true, ...msg });
    },
  });

  const clients = new Map<number, WsClientData>();
  let nextClientId = 1;
  const serverWebSockets = new Set<ServerWebSocket<WsClientData>>();
  const byClientId = new Map<number, { send(data: string): void }>();

  function sendTo(ws: { send(data: string): void }, payload: unknown): void {
    try {
      ws.send(JSON.stringify(payload));
    } catch {}
  }

  function broadcastAll(payload: Record<string, unknown>): void {
    for (const ws of serverWebSockets) sendTo(ws, { push: true, ...payload });
  }

  /**
   * The token this listener requires. Auth is ON by default:
   *  - `noAuth: true` (or `getAuthToken()` returning undefined after an explicit
   *    opt-out) turns it OFF, and that is refused on a non-loopback bind;
   *  - otherwise an explicit `authToken` wins, and failing that the persisted
   *    token (`FOX_AGENT_HOME/gateway-token`, 0600) is generated and required.
   */
  function liveAuthToken(): string | undefined {
    if (opts.noAuth) return undefined;
    if (opts.getAuthToken) return opts.getAuthToken();
    if (opts.authToken) return opts.authToken;
    return persistedGatewayToken();
  }

  const boundHost = opts.hostname ?? "127.0.0.1";
  if (!isLoopbackHost(boundHost) && liveAuthToken() === undefined) {
    throw new Error(
      `gateway: refusing to bind ${boundHost} without authentication — set [gateway] authToken or bind 127.0.0.1`,
    );
  }

  /** Token carried by the session cookie the WS upgrade sets (so media/img and
   *  sandboxed plugin panels never need `?token=` in their URLs). */
  const AUTH_COOKIE = "fox_gwid";
  function cookieToken(req: Request): string | null {
    const header = req.headers.get("cookie") ?? "";
    for (const part of header.split(";")) {
      const i = part.indexOf("=");
      if (i < 0) continue;
      if (part.slice(0, i).trim() === AUTH_COOKIE) {
        try {
          return decodeURIComponent(part.slice(i + 1).trim());
        } catch {
          return null;
        }
      }
    }
    return null;
  }

  function tokenOk(req: Request, url: URL): boolean {
    const want = liveAuthToken();
    if (!want) return true;
    const bearer = req.headers.get("authorization") ?? "";
    const given =
      url.searchParams.get("token") ??
      (bearer.startsWith("Bearer ") ? bearer.slice(7) : null) ??
      cookieToken(req);
    if (given === null) return false;
    // constant-time on equal length; length compare leaks nothing useful locally
    return given.length === want.length && timingSafeEqual(Buffer.from(given), Buffer.from(want));
  }

  /** Clamp a client-supplied limit so `-1`/NaN cannot turn into "unlimited". */
  function clampLimit(raw: unknown, def: number, max = 500): number {
    const n = Number(raw);
    if (!Number.isFinite(n)) return def;
    return Math.max(1, Math.min(max, Math.floor(n)));
  }

  function jsonError(msg: string, status = 400): Response {
    return Response.json({ error: msg }, { status });
  }

  /** Resolve a path inside uiDir with symlink confinement (realpath prefix). */
  function uiDirFile(uiDir: string, rel: string): string | null {
    if (!rel || rel.includes("\0")) return null;
    let root: string;
    try {
      root = realpathSync(uiDir);
    } catch {
      return null;
    }
    const p = join(root, rel);
    let real: string;
    try {
      real = realpathSync(p);
    } catch {
      return null;
    }
    if (real !== root && !real.startsWith(root + sep)) return null;
    try {
      if (!statSync(real).isFile()) return null;
    } catch {
      return null;
    }
    return real;
  }

  /** `?mode=chat|work` narrows a listing to one surface; anything else = all. */
  function modeFilter(url: URL): "work" | "chat" | undefined {
    const m = url.searchParams.get("mode");
    return m === "chat" || m === "work" ? m : undefined;
  }

  async function handleHttp(req: Request): Promise<Response> {
    const url = new URL(req.url);
    let path: string;
    try {
      path = decodeURIComponent(url.pathname);
    } catch {
      return jsonError("bad request path", 400);
    }

    if (req.method === "OPTIONS") return withCors(new Response(null, { status: 204 }), req);

    // Unauthenticated liveness probe: minimal, no pid/env/version. Everything
    // else (capabilities, assets, api, plugin routes) needs the token.
    if (path === "/health" || path === "/api/health") {
      if (!tokenOk(req, url)) return Response.json({ ok: true });
      return Response.json({
        ok: true,
        version: VERSION,
        pid: process.pid,
        daemon: true,
        uiDir: opts.getUiDir?.() ?? opts.uiDir ?? null,
        activeTurns: bridge.activeTurnCount(),
        clients: clients.size,
      });
    }
    if (!tokenOk(req, url)) return withCors(jsonError("unauthorized", 401), req);

    if (path === "/api/capabilities") return Response.json(GATEWAY_PROTOCOL);

    // Static UI assets: when `uiDir` is configured, read fresh from disk on
    // every request so editing HTML/CSS/JS never needs a fox rebuild.
    const uiDir = opts.getUiDir?.() ?? opts.uiDir;
    const serveFile = (name: string, contentType: string): Response | null => {
      if (uiDir) {
        const p = uiDirFile(uiDir, name);
        if (p) {
          return new Response(readFileSync(p), {
            headers: {
              "content-type": contentType,
              "cache-control": "no-store",
              "x-content-type-options": "nosniff",
            },
          });
        }
      }
      if (ASSETS[name] !== undefined) {
        return new Response(ASSETS[name], {
          headers: {
            "content-type": contentType,
            "cache-control": "no-cache",
            "x-content-type-options": "nosniff",
          },
        });
      }
      return null;
    };

    if (path === "/" || path === "/index.html" || path === "/ui.html") {
      const page =
        serveFile("ui.html", MIME.html) ??
        new Response("ui.html missing", { status: 500 });
      // The page's own <link>/<script> requests for /ui.css and /ui.js arrive
      // BEFORE the WS upgrade can set the session cookie, so a ?token= entry
      // URL loaded an unstyled page. Stamp the cookie here, where the token is
      // already known.
      const tok = liveAuthToken();
      if (tok && tokenOk(req, url) && !cookieToken(req)) {
        page.headers.set(
          "set-cookie",
          `${AUTH_COOKIE}=${encodeURIComponent(tok)}; HttpOnly; SameSite=Strict; Path=/`,
        );
      }
      return page;
    }
    const staticFiles: Record<string, string> = {
      "/ui.js": MIME.js,
      "/markdown.js": MIME.js,
      "/transport.js": MIME.js,
      "/ui.css": MIME.css,
      "/sw.js": MIME.js,
      "/manifest.webmanifest": "application/manifest+json",
      "/icon.svg": "image/svg+xml",
    };
    if (staticFiles[path]) {
      // Also allow arbitrary extra custom files (fonts, images, chunks) in uiDir
      const r = serveFile(path.slice(1), staticFiles[path]!);
      if (r) return r;
    }
    if (uiDir && path !== "/ws" && !path.startsWith("/api/") && !path.startsWith("/plugin/")) {
      // Custom asset fallback for uiDir (realpath-confined, typed by extension)
      const safe = /^[A-Za-z0-9_./-]+$/.test(path.slice(1)) && !path.slice(1).includes("..");
      if (safe) {
        const custom = uiDirFile(uiDir, path.slice(1));
        if (custom) {
          return new Response(readFileSync(custom), {
            headers: {
              "content-type": extensionMime(custom),
              "cache-control": "no-store",
              "x-content-type-options": "nosniff",
            },
          });
        }
      }
    }

    if (path.startsWith("/api/")) {
      const listLimit = clampLimit(url.searchParams.get("limit"), 100);
      if (path === "/api/sessions" && req.method === "GET") {
        const cwd = url.searchParams.get("cwd") ?? undefined;
        const offset = Number(url.searchParams.get("offset") ?? 0) || 0;
        return Response.json(engine.sessions(listLimit, cwd, offset, modeFilter(url)));
      }
      if (path === "/api/folders" && req.method === "GET") {
        return Response.json(engine.folders(modeFilter(url)));
      }
      if (path === "/api/sessions" && req.method === "POST") {
        const body = (await req.json().catch(() => ({}))) as { cwd?: string; mode?: string };
        const created = engine.createSession(body.cwd, body.mode ? chatModeOf(body.mode) : undefined);
        broadcastAll({ event: "sessions.changed" });
        return Response.json(created);
      }
      if (path === "/api/search" && req.method === "GET") {
        return Response.json(
          engine.searchSessions(url.searchParams.get("q") ?? "", listLimit),
        );
      }
      if (path === "/api/themes" && req.method === "GET") {
        return Response.json(themeNames());
      }
      if (path === "/api/settings" && req.method === "GET") {
        return Response.json(engine.settings());
      }
      if (path === "/api/settings" && req.method === "POST") {
        const body = (await req.json().catch(() => ({}))) as { values?: Record<string, unknown> };
        try {
          return Response.json(await engine.updateSettings(body.values ?? {}));
        } catch (e) {
          return jsonError((e as Error).message ?? String(e));
        }
      }
      if (path === "/api/plugins" && req.method === "GET") {
        return Response.json(engine.pluginContributions());
      }
      const mediaM = /^\/api\/media\/([A-Za-z0-9_-]+)\/([a-f0-9]{64})$/.exec(path);
      if (mediaM) {
        const blob = mediaBlob(mediaM[1]!, mediaM[2]!);
        if (!blob) return new Response("not found", { status: 404 });
        const mime = safeMediaMime(blob.mime);
        return new Response(new Uint8Array(blob.data), {
          headers: {
            "content-type": mime,
            "cache-control": "public, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
            ...(mime === "application/octet-stream"
              ? { "content-disposition": "attachment" }
              : {}),
          },
        });
      }
      const sessM = /^\/api\/session\/([A-Za-z0-9_-]+)(\/(fork|rename|mode))?$/.exec(path);
      if (sessM) {
        const id = sessM[1]!;
        const sub = sessM[3];
        if (sub === "mode" && req.method === "POST") {
          const body = (await req.json().catch(() => ({}))) as { mode?: string };
          const changed = engine.changeSessionMode(id, chatModeOf(body.mode));
          broadcastAll({ event: "sessions.changed" });
          return Response.json(changed);
        }
        if (!sub && req.method === "GET") {
          const info = engine.sessionInfo(id);
          if (!info) return jsonError("no such session", 404);
          const before = url.searchParams.has("before")
            ? Number(url.searchParams.get("before"))
            : undefined;
          const limit = clampLimit(url.searchParams.get("limit"), 120);
          const includeHidden = url.searchParams.get("includeHidden") === "1";
          const stampOnly = url.searchParams.get("stampOnly") ?? undefined;
          return Response.json({ info, page: engine.transcript(id, before, limit, includeHidden, stampOnly) });
        }
        if (sub === "fork" && req.method === "POST") {
          const body = (await req.json().catch(() => ({}))) as { uptoSeq?: number };
          return Response.json(engine.forkSession(id, body.uptoSeq));
        }
        if (sub === "rename" && req.method === "POST") {
          const body = (await req.json().catch(() => ({}))) as { title?: string };
          if (!body.title?.trim()) return jsonError("title required");
          engine.renameSession(id, body.title.trim());
          return Response.json({ ok: true });
        }
        if (!sub && req.method === "DELETE") {
          try {
            return Response.json(engine.deleteSession(id));
          } catch (e) {
            return jsonError((e as Error).message);
          }
        }
      }
      return jsonError("not found", 404);
    }

    // Plugin HTTP routes: /plugin/<name>/<path...>
    const plugM = /^\/plugin\/([^/]+)\/(.+)$/.exec(path);
    if (plugM) {
      const name = plugM[1]!;
      const rest = plugM[2]!;
      if (req.method !== "GET" && req.method !== "POST")
        return new Response("method not allowed", { status: 405 });
      const plugin = activePlugins().find((p) => p.name === name && p.gateway);
      if (!plugin?.gateway) return new Response("unknown gateway plugin", { status: 404 });
      // Panel HTML: /<panelId>.html
      if (rest.endsWith(".html") && plugin.gateway.panels) {
        const pid = rest.slice(0, -5);
        const panel = Object.hasOwn(plugin.gateway.panels, pid) ? plugin.gateway.panels[pid] : undefined;
        if (panel) {
          const html = typeof panel.html === "function" ? panel.html() : panel.html;
          return new Response(html, {
            headers: { "content-type": MIME.html, "cache-control": "no-cache" },
          });
        }
      }
      const routes = plugin.gateway.routes ?? {};
      const handler = Object.hasOwn(routes, rest) ? routes[rest] : undefined;
      if (handler) return await handler(req);
      return new Response("not found", { status: 404 });
    }

    return new Response("not found", { status: 404 });
  }

  /**
   * Same-origin only: a browser `Origin` is allowed when its host:port equals
   * this request's `Host`, AND that Host is in this listener's own allowlist
   * (the configured bind host or a loopback name). Comparing Origin to the
   * attacker-supplied Host alone let a DNS-rebinding page (evil.com pointing at
   * 127.0.0.1) through. Native clients (CLI, curl, desktop shells) send no
   * Origin and pass through.
   */
  function allowedOrigin(req: Request): boolean {
    const origin = req.headers.get("origin");
    if (!origin) return true;
    if (origin === "null") return false;
    try {
      const o = new URL(origin);
      const host = req.headers.get("host") ?? "";
      const hostname = o.hostname.toLowerCase();
      if (!(isLoopbackHost(hostname) || hostname === boundHost.toLowerCase())) return false;
      return !!host && o.host === host;
    } catch {
      return false;
    }
  }

  function withCors(res: Response, req: Request): Response {
    const origin = req.headers.get("origin");
    if (origin && allowedOrigin(req)) {
      res.headers.set("access-control-allow-origin", origin);
      res.headers.set("access-control-allow-methods", "GET, POST, DELETE, OPTIONS");
      res.headers.set("access-control-allow-headers", "authorization, content-type");
      res.headers.set("vary", "origin");
    }
    res.headers.set("x-content-type-options", "nosniff");
    return res;
  }

  const server = Bun.serve<WsClientData>({
    port: opts.port ?? 8787,
    hostname: opts.hostname ?? "127.0.0.1",
    // Keepalive: ping + drop sockets that stop answering. `0` (the old value)
    // left half-open connections holding subscriptions forever.
    idleTimeout: 120,
    async fetch(req, srv) {
      const url = new URL(req.url);
      // A cross-origin request has no business reaching a localhost daemon:
      // reject before the route handler (and before the WS upgrade) runs.
      if (!allowedOrigin(req))
        return new Response("forbidden origin", { status: 403 });
      if (req.method === "OPTIONS") return withCors(new Response(null, { status: 204 }), req);
      if (url.pathname === "/ws") {
        if (!tokenOk(req, url)) return new Response("unauthorized", { status: 401 });
        const cid = nextClientId++;
        // The bootstrap token arrived in the WS URL; hand the page an HttpOnly
        // cookie so later subresource loads (media, plugin panels) authorize
        // without a `?token=` in their URLs.
        const tok = liveAuthToken();
        const ok = srv.upgrade(req, {
          data: { id: cid, sessions: new Set<string>() },
          ...(tok
            ? {
                headers: {
                  "set-cookie": `${AUTH_COOKIE}=${encodeURIComponent(tok)}; HttpOnly; SameSite=Strict; Path=/`,
                },
              }
            : {}),
        });
        if (!ok) return new Response("upgrade failed", { status: 400 });
        return undefined as unknown as Response;
      }
      try {
        return withCors(await handleHttp(req), req);
      } catch (e) {
        return withCors(jsonError((e as Error)?.message ?? String(e), 500), req);
      }
    },
    websocket: {
      open(ws) {
        const data = ws.data as WsClientData;
        clients.set(data.id, data);
        serverWebSockets.add(ws);
        byClientId.set(data.id, ws);
        sendTo(ws, {
          push: true,
          event: "hello",
          clientId: data.id,
          version: VERSION,
          pid: process.pid,
          daemon: true,
          capabilities: GATEWAY_PROTOCOL.methods,
          protocol: GATEWAY_PROTOCOL,
          runningSessions: engine.sessions(200).filter((s) => s.running).map((s) => s.id),
        });
      },
      close(ws) {
        const data = ws.data as WsClientData;
        clients.delete(data.id);
        serverWebSockets.delete(ws);
        byClientId.delete(data.id);
        for (const sid of data.sessions) engine.unwatch(sid);
        data.sessions.clear();
        // Prompts owned by this socket can never be answered now — cancel them
        // so their PromptSession/closure do not leak in the engine map.
        engine.dropClient(data.id);
      },
      message(ws, raw) {
        void (async () => {
          const data = ws.data as WsClientData;
          let frame: { id?: number | string; method?: string; params?: Record<string, unknown> };
          try {
            const parsed: unknown = JSON.parse(String(raw));
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
              sendTo(ws, { id: null, error: "invalid frame" });
              return;
            }
            frame = parsed as typeof frame;
          } catch {
            sendTo(ws, { id: null, error: "invalid JSON" });
            return;
          }
          const id = frame.id;
          const method = String(frame.method ?? "");
          const p = (frame.params ?? {}) as Record<string, unknown>;
          // Session ids are local alphanumerics; reject any other shape before
          // it reaches the store (a bogus id would create an orphan db file).
          const sidOf = (v: unknown): string => {
            const s = String(v ?? "");
            if (!/^[A-Za-z0-9_-]{1,64}$/.test(s)) throw new Error("invalid session id");
            return s;
          };
          // Workspace reads resolve cwd server-side from a session id, never
          // from a client-supplied path (arbitrary directory listing/read).
          const cwdOfSession = (v: unknown): string => {
            const sid = sidOf(v);
            const cwd = engine.sessionCwd(sid);
            if (!cwd) throw new Error("no such session");
            return cwd;
          };
          const reply = (result: unknown) => {
            if (id !== undefined) sendTo(ws, { id, result });
          };
          const fail = (e: unknown) => {
            if (id !== undefined)
              sendTo(ws, { id, error: (e as Error)?.message ?? String(e) });
          };
          try {
            switch (method) {
              case "ping":
                reply({ ok: true });
                break;
              case "sessions.list": {
                const cwd = typeof p.cwd === "string" && p.cwd ? p.cwd : undefined;
                const limit = clampLimit(p.limit, 100);
                const offset = Number.isFinite(Number(p.offset)) ? Math.max(0, Math.floor(Number(p.offset))) : 0;
                // `mode` filters the sidebar to one of the two surfaces; absent
                // means every session (the CLI's flat list).
                const mode = typeof p.mode === "string" && p.mode ? chatModeOf(p.mode) : undefined;
                // Paged form only when the caller asks for a page: the bare
                // `{ limit }` list still answers with a plain array (the
                // shape every existing client and test expects).
                if (p.page === true) reply(engine.sessionPage(cwd, offset, limit, mode));
                else reply(engine.sessions(limit, cwd, offset, mode));
                break;
              }
              case "sessions.folders": {
                const mode = typeof p.mode === "string" && p.mode ? chatModeOf(p.mode) : undefined;
                reply(engine.folders(mode));
                break;
              }
              case "sessions.search": {
                const mode = typeof p.mode === "string" && p.mode ? chatModeOf(p.mode) : undefined;
                reply(engine.searchSessions(String(p.q ?? ""), clampLimit(p.limit, 50), mode));
                break;
              }
              case "sessions.create": {
                const mode = typeof p.mode === "string" && p.mode ? chatModeOf(p.mode) : undefined;
                reply(engine.createSession(typeof p.cwd === "string" ? p.cwd : undefined, mode));
                broadcastAll({ event: "sessions.changed" });
                break;
              }
              case "session.mode":
                reply(
                  engine.changeSessionMode(
                    String(p.sessionId ?? p.id ?? ""),
                    chatModeOf(p.mode),
                  ),
                );
                break;
              case "sessions.get": {
                const sid = String(p.id ?? "");
                reply({
                  info: engine.sessionInfo(sid),
                  page: engine.transcript(
                    sid,
                    p.before !== undefined ? Number(p.before) : undefined,
                    p.limit !== undefined ? clampLimit(p.limit, 120) : undefined,
                    p.includeHidden === true,
                    typeof p.stampOnly === "string" ? p.stampOnly : undefined,
                  ),
                });
                break;
              }
              case "sessions.transcript": {
                const sid = String(p.id ?? "");
                reply(
                  engine.transcript(
                    sid,
                    p.before !== undefined ? Number(p.before) : undefined,
                    p.limit !== undefined ? clampLimit(p.limit, 200) : undefined,
                    p.includeHidden === true,
                    typeof p.stampOnly === "string" ? p.stampOnly : undefined,
                  ),
                );
                break;
              }
              case "sessions.rename":
                engine.renameSession(String(p.id), String(p.title ?? ""));
                reply({ ok: true });
                break;
              case "sessions.fork":
                reply(
                  engine.forkSession(
                    String(p.id),
                    p.uptoSeq !== undefined ? Number(p.uptoSeq) : undefined,
                  ),
                );
                break;
              case "sessions.delete":
                reply(engine.deleteSession(String(p.id)));
                break;
              case "sessions.subscribe": {
                const ids = Array.isArray(p.ids) ? p.ids.map(String) : [String(p.id ?? "")];
                for (const sid of ids.filter(Boolean)) {
                  if (data.sessions.has(sid)) continue;
                  data.sessions.add(sid);
                  engine.watch(sid);
                  sendTo(ws, {
                    push: true,
                    event: "session.running",
                    sessionId: sid,
                    running: bridge.owner.turnRunning(sid),
                    queued: bridge.queuedCount?.(sid) ?? 0,
                  });
                  sendTo(ws, {
                    push: true,
                    event: "session.steers",
                    sessionId: sid,
                    steers: bridge.owner.peekSteer(sid),
                  });
                }
                reply({ ok: true });
                break;
              }
              case "sessions.unsubscribe": {
                const ids = Array.isArray(p.ids)
                  ? p.ids.map(String)
                  : p.id !== undefined
                    ? [String(p.id)]
                    : [...data.sessions];
                for (const sid of ids) {
                  if (!data.sessions.has(sid)) continue;
                  data.sessions.delete(sid);
                  engine.unwatch(sid);
                }
                reply({ ok: true });
                break;
              }
              case "turn.send":
                reply(
                  engine.sendMessage({
                    sessionId: String(p.sessionId),
                    text: String(p.text ?? ""),
                    lit: p.lit === true,
                    clientId: data.id,
                    ...(Array.isArray(p.attachments)
                      ? { attachments: p.attachments as { mimeType: string; data: string; filename?: string }[] }
                      : {}),
                  }),
                );
                break;
              case "turn.steer":
                reply(engine.steer(String(p.sessionId), String(p.text ?? "")));
                break;
              case "turn.withdraw":
                reply(
                  engine.withdraw(
                    String(p.sessionId),
                    typeof p.index === "number" ? p.index : undefined,
                  ),
                );
                break;
              case "turn.abort":
                reply(engine.abort(String(p.sessionId)));
                break;
              case "status.get":
                reply(engine.statusBar(String(p.sessionId)));
                break;
              case "session.effort":
                reply(engine.setEffort(String(p.sessionId), String(p.effort ?? "")));
                break;
              case "usage.get":
                reply(engine.usage(String(p.sessionId)));
                break;
              case "models.list":
                reply(
                  engine.modelsList(
                    p.current && typeof p.current === "object"
                      ? (p.current as { model: string; label?: string; baseUrl: string })
                      : undefined,
                  ),
                );
                break;
              case "workspace.tree":
                reply(workspaceTree(cwdOfSession(p.sessionId), p.subdir ? String(p.subdir) : ""));
                break;
              case "workspace.info":
                reply(await workspaceInfo(cwdOfSession(p.sessionId)));
                break;
              case "workspace.diff":
                reply(await workspaceDiff(cwdOfSession(p.sessionId), p.path ? String(p.path) : undefined));
                break;
              case "themes.catalog":
                reply(engine.themeCatalog());
                break;
              case "settings.get":
                reply(engine.settings());
                break;
              case "settings.set":
                reply(
                  await engine.updateSettings(
                    p.values && typeof p.values === "object" && !Array.isArray(p.values)
                      ? (p.values as Record<string, unknown>)
                      : {},
                  ),
                );
                break;
              case "files.at":
                reply(engine.filesAt(cwdOfSession(p.sessionId), String(p.query ?? "")));
                break;
              case "command.list":
                reply(
                  engine.commandSpecs().map((c) => ({
                    name: c.name,
                    desc: c.desc,
                    usage: c.usage,
                    arg: c.arg,
                    help: c.help,
                    ...(c.mutates ? { mutates: true } : {}),
                  })),
                );
                break;
              case "command.complete":
                reply(engine.complete(String(p.line ?? "")));
                break;
              case "command.run": {
                // `sessionId: null` runs a session-independent command (no
                // session is created just to answer `/help`).
                const raw = p.sessionId;
                const sid = typeof raw === "string" && raw ? sidOf(raw) : "";
                reply(engine.runCommand(sid, String(p.input ?? ""), data.id));
                break;
              }
              case "prompt.answer":
                reply(
                  engine.promptAnswer(
                    data.id,
                    String(p.promptId ?? ""),
                    {
                      index: p.index !== undefined ? Number(p.index) : undefined,
                      value: p.value !== undefined ? String(p.value) : undefined,
                      filter: p.filter !== undefined ? String(p.filter) : undefined,
                      custom: p.custom === true,
                      filterOnly: p.filterOnly === true,
                    },
                  ),
                );
                break;
              case "prompt.cancel":
                engine.cancelPrompt(String(p.promptId ?? ""), data.id);
                reply({ ok: true });
                break;
              case "context.apply":
                reply(
                  engine.applyContextOps(
                    String(p.sessionId),
                    Array.isArray(p.ops) ? p.ops : [],
                  ),
                );
                break;
              case "context.undo":
                reply(engine.undoContext(String(p.sessionId)));
                break;
              case "context.redo":
                reply(engine.redoContext(String(p.sessionId)));
                break;
              case "context.ops":
                reply(engine.nodeOps(String(p.sessionId)));
                break;
              case "context.view":
                reply(engine.contextView(String(p.sessionId)));
                break;
              case "context.prune":
                reply(
                  engine.prune(String(p.sessionId), {
                    ...(p.mode !== undefined ? { mode: String(p.mode) } : {}),
                    ...(p.confirm === true ? { confirm: true } : {}),
                  }),
                );
                break;
              case "plugins.list":
                reply(engine.pluginContributions());
                break;
              case "plugins.call": {
                const name = String(p.plugin ?? "");
                const methodName = String(p.method ?? "");
                const plugin = activePlugins().find((pl) => pl.name === name);
                const methods = plugin?.gateway?.methods ?? {};
                // Object.hasOwn: `constructor`/`toString` must not resolve to
                // Object.prototype members and get invoked as plugin methods.
                const fn = Object.hasOwn(methods, methodName) ? methods[methodName] : undefined;
                if (!fn) throw new Error(`unknown plugin method ${name}.${methodName}`);
                reply(
                  await fn(p.params, {
                    plugin: name,
                    ...(p.sessionId !== undefined ? { sessionId: String(p.sessionId) } : {}),
                    broadcast: (ev) =>
                      broadcastAll({ ...ev, event: `plugin.${name}` }),
                  }),
                );
                break;
              }
              default: {
                // Allow namespaced `plugin.<name>.<method>` shorthand
                const m = /^plugin\.([^.]+)\.(.+)$/.exec(method);
                if (m) {
                  const plugin = activePlugins().find((pl) => pl.name === m[1]);
                  const methods = plugin?.gateway?.methods ?? {};
                  const fn = Object.hasOwn(methods, m[2]!) ? methods[m[2]!] : undefined;
                  if (!fn) throw new Error(`unknown method ${method}`);
                  reply(
                    await fn(p, {
                      plugin: m[1]!,
                      ...(p.sessionId !== undefined ? { sessionId: String(p.sessionId) } : {}),
                      broadcast: (ev) => broadcastAll({ ...ev, event: `plugin.${m[1]}` }),
                    }),
                  );
                } else {
                  throw new Error(`unknown method: ${method}`);
                }
              }
            }
          } catch (e) {
            fail(e);
          }
        })();
      },
    },
  });

  const port = server.port ?? opts.port ?? 8787;
  const hostname = server.hostname ?? opts.hostname ?? "127.0.0.1";
  const url = `http://${hostname}:${port}`;
  // The address a browser should OPEN: carries the token once so the WS
  // upgrade can exchange it for the HttpOnly cookie (the page then scrubs it
  // from the address bar). `url` itself stays bare for programmatic clients.
  const entryUrl = (() => {
    const t = liveAuthToken();
    return t ? `${url}/?token=${encodeURIComponent(t)}` : url;
  })();

  return Promise.resolve({
    port,
    hostname,
    url,
    entryUrl,
    clients: () => clients.size,
    stop: async () => {
      for (const data of clients.values()) engine.dropClient(data.id);
      await server.stop(true);
      for (const data of clients.values()) {
        for (const sid of data.sessions) engine.unwatch(sid);
        data.sessions.clear();
      }
      engine.reset();
      serverWebSockets.clear();
      byClientId.clear();
      clients.clear();
    },
  });
}

/**
 * The daemon-owned gateway controller: start/stop/status + config change
 * reaction. Stored on the daemon so `fox gateway` (a thin client over the
 * daemon socket) only toggles it and exits — the server keeps running.
 */
export function createGatewayController(opts: {
  bridge: GatewayBridge;
  getConfig: () => Config;
}): GatewayController {
  let handle: GatewayHandle | null = null;
  let startedAt = 0;
  let explicitBind: { port?: number; hostname?: string } | null = null;
  // Serialize start/stop through one chain: two concurrent starts both saw
  // `handle` non-null and raced to bind the same port.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => {});
    return run;
  };

  const effective = (g: GatewayConfig, patch?: { port?: number; hostname?: string }) => ({
    port: patch?.port ?? explicitBind?.port ?? g.port ?? 8787,
    hostname: patch?.hostname ?? explicitBind?.hostname ?? g.hostname ?? "127.0.0.1",
    authToken: effectiveAuthToken(g),
    noAuth: g.noAuth === true,
    uiDir: g.uiDir,
  });

  const open = (want: ReturnType<typeof effective>) =>
    createGatewayServer({
      bridge: opts.bridge,
      port: want.port,
      hostname: want.hostname,
      authToken: want.authToken,
      getAuthToken: () => effectiveAuthToken(opts.getConfig().gateway ?? {}),
      noAuth: want.noAuth,
      uiDir: want.uiDir,
      getUiDir: () => opts.getConfig().gateway?.uiDir,
    });

  const controller: GatewayController = {
    start(o = {}) {
      return serial(async () => {
        if (o.port !== undefined || o.hostname !== undefined)
          explicitBind = { port: o.port, hostname: o.hostname };
        const want = effective(o.config ?? opts.getConfig().gateway ?? {}, {
          port: o.port,
          hostname: o.hostname,
        });
        if (handle) {
          if (handle.port === want.port && handle.hostname === want.hostname)
            return controller.status();
          // Bind changed: create the new listener BEFORE stopping the old so a
          // failed bind (EADDRINUSE) leaves the working one up. The token is
          // read live per request, so a token-only change needs no restart.
          const old = handle;
          try {
            handle = await open(want);
          } catch (e) {
            handle = old;
            throw e;
          }
          await old.stop();
        } else {
          handle = await open(want);
        }
        startedAt = Date.now();
        return controller.status();
      });
    },
    stop() {
      return serial(async () => {
        if (handle) {
          await handle.stop();
          handle = null;
        }
        return controller.status();
      });
    },
    status(): GatewayStatus {
      if (!handle) return { running: false, clients: 0 };
      return {
        running: true,
        port: handle.port,
        hostname: handle.hostname,
        url: handle.url,
        entryUrl: handle.entryUrl,
        clients: handle.clients(),
        startedAt,
      };
    },
    onConfigChange(next?: GatewayConfig) {
      if (!handle) return;
      const g = next ?? opts.getConfig().gateway ?? {};
      const portChanged =
        g.port !== undefined &&
        handle.port !== g.port &&
        explicitBind?.port === undefined;
      const hostChanged =
        g.hostname !== undefined &&
        handle.hostname !== g.hostname &&
        explicitBind?.hostname === undefined;
      const noAuthChanged = (g.noAuth === true) !== (effectiveAuthToken(g) === undefined);
      if (!portChanged && !hostChanged && !noAuthChanged) return;
      void controller.start({ config: g }).catch((e) => {
        console.error(
          `fox-agent: gateway restart failed: ${(e as Error)?.message ?? e}\n`,
        );
      });
    },
    async close() {
      if (handle) {
        await handle.stop();
        handle = null;
      }
    },
  };
  return controller;
}


