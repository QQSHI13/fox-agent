/**
 * The session OWNER daemon: one process per machine (per FOX_AGENT_HOME) that
 * owns a `TurnOwner`, runs turns for whichever client asks, and owns the MCP
 * children.
 *
 * A unix-socket server speaking NDJSON `Link`, holding one `TurnOwner`
 * instance (steer.ts) and driving `runTurnCore` through it. A turn is keyed by a client-chosen `turnId`, and its events are
 * BROADCAST to every connection subscribed to that session — that is what makes
 * two windows render one turn live.
 *
 * Why a daemon at all: without one every fox process has its own steer state
 * and needs a cross-process lock to keep two writers from interleaving one
 * session's transcript. Once one process owns every turn, that state is
 * in-process state and no lock is needed at all.
 *
 * The MCP children live here too (`mcp/pool.ts`): one daemon, one reload, one
 * marker, one socket. There used to be a separate `--mcp-pool` daemon with its
 * own socket; it is gone, and so is backwards compatibility with its protocol.
 *
 * Spawn: on demand — the client probes for an answering socket first so a live
 * daemon is never displaced, and a socket file left by a SIGKILL is replaced.
 * No idle exit: the owner is meant to be always on.
 */
import { createServer, type Socket } from "node:net";
import { chmodSync, existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { agentHome } from "../core/paths.ts";
import { connectIpc, Link, socketAnswers } from "../core/ipc.ts";
import { OWNER_FLAG, ownerDaemonArgv, canExecve } from "../core/restart.ts";
import {
  daemonBuildId,
  readReloadMarker,
  writeReloadMarker,
} from "../core/daemonbuild.ts";
import { TurnOwner, type SessionHost } from "../loop/steer.ts";
import {
  cancelMcpIdle,
  createMcpHost,
  isMcpMethod,
  setLocalMcpHost,
  touchMcpIdle,
} from "../mcp/pool.ts";
import type { UiBridge, UiStep } from "../core/ui.ts";
import type {
  GatewayBridge,
  GatewayController,
} from "../gateway/types.ts";
import { createGatewayController } from "../gateway/server.ts";
import { runTurnCore } from "../loop/turn.ts";
import { sessionTeardown } from "../tools/index.ts";
import { cancelLspIdle, shutdownLsp, touchLspIdle } from "../lsp/client.ts";
import { getSession, lastMessage } from "../store/db.ts";
import type { Config } from "../core/config.ts";
import type { MediaPart, ProviderConfig } from "../providers/types.ts";
import type { AgentEvent } from "../core/events.ts";
import { createDaemonConfig, providerFromConfig } from "./config.ts";
import {
  clearInflight,
  clearQueue,
  clearSteers,
  durableSteers,
  inflightTurns,
  queuedTurns,
  recordInflight,
  recordQueue,
  recordSteers,
} from "./inflight.ts";

/** argv flag that starts the owner daemon. Defined in core/restart.ts (where
 * `ownerDaemonArgv` builds the reload argv; defining it here would be a cycle)
 * and re-exported so the spawner and the reload cannot disagree. */
export { OWNER_FLAG };

/** The owner's socket. One fixed name — the owner is per FOX_AGENT_HOME. */
export function ownerSocketPath(): string {
  return join(agentHome(), "owner.sock");
}

/**
 * Marker name (→ `<agentHome>/owner.reload`) written while the owner swaps
 * binaries (drain → unlink → execve). One daemon now, so one marker.
 */
const OWNER_RELOAD_MARKER = "owner";

/** How often the owner re-checks that IT is still the one at the public socket path. */
const OWNER_CHECK_MS = 3_000;

/**
 * Wire protocol version: a client/binary mismatch must be told, not misread.
 *
 * Still 1 after `reload` and `ping.build` were added: the change is additive.
 * An old daemon ignores the unknown `build` field and refuses `reload` with a
 * clear "unknown owner method" error (the client treats that as "cannot
 * reload", not as a broken socket), so a new client can still USE an old
 * owner — and bumping here would turn every binary upgrade into the very
 * "restart both" refusal the reload exists to avoid.
 */
export const OWNER_PROTO = 1;

/** One connected client: the channel plus what it subscribed to. */
interface Conn {
  link: Link;
  sock: Socket;
  /** identity the MCP host keys this connection's declaration by */
  id: string;
  /** sessions this client asked to receive live events for */
  sessions: Set<string>;
}

export async function runOwnerDaemon(
  sockPath: string,
  configPath?: string,
): Promise<void> {
  // Never displace a live owner: probe for an answer, don't just trust the file.
  if (await socketAnswers(sockPath)) process.exit(0);
  // A brand-new FOX_AGENT_HOME has no directory yet: the socket bind below
  // would fail with EACCES (the parent is missing) and every client would
  // report "could not reach or start the owner daemon". It also seeds the
  // store layout the daemon is about to read.
  mkdirSync(dirname(sockPath), { recursive: true });

  // Snapshot what the PREVIOUS daemon left on disk BEFORE this one serves any
  // client. The replay sweep runs ~50 ms after boot (it needs the config and
  // the store), and by then a client can already have asked for a turn — whose
  // own queue marker would then be replayed on top of the live request and the
  // message would run twice. Reading the snapshot here, while no socket is
  // accepting yet, makes the sweep mean "what the dead daemon left", never
  // "what just arrived".
  const bootInflight = inflightTurns();
  const bootQueue = queuedTurns();
  const bootSteers = durableSteers();

  const owner = new TurnOwner();
  // The MCP children live here too: one daemon, one reload, one socket. A turn
  // this process runs reaches them in-process (`setLocalMcpHost`); a client
  // reaches them over this same link (the `mcp*` methods below).
  const mcp = createMcpHost();
  setLocalMcpHost(mcp);
  let nextConnId = 1;
  const conns = new Set<Conn>();

  // Pin FOX_AGENT_CONFIG to this daemon's file: buildRegistry and execve
  // reload read it via effectiveConfigPath(), which otherwise defaults.
  if (configPath) process.env.FOX_AGENT_CONFIG = configPath;
  // Global config owned by the daemon: read at boot, watched on disk, writable
  // over IPC, and broadcast to every connected client on change.
  const cfg = createDaemonConfig({
    configPath,
    mcp,
    onChange: (snap, info) => {
      for (const c of conns)
        c.link.notify({
          type: "config_changed",
          reason: info.reason,
          pluginsReloaded: info.pluginsReloaded,
          config: snap.config,
          provider: snap.provider,
          path: snap.path,
          hash: snap.hash,
        });
      gwCtl?.onConfigChange(snap.config.gateway);
    },
  });
  /**
   * The in-daemon web gateway controller. Undefined until bound (or started
   * via `fox gateway` / IPC `gateway.start`). Declared here so config `onChange`
   * (above) can push gateway config changes to it.
   */
  let gwCtl: GatewayController | undefined;
  /** Lazy controller: constructing it never binds a port until start(). */
  const gateway = (): GatewayController => {
    if (!gwCtl) {
      const created: GatewayController = createGatewayController({
        bridge: {
          publish,
          localSubs,
          owner,
          enqueueTurn,
          abortSession,
          attachSessionHost,
          detachSessionHost,
          config: cfg,
          activeTurnCount: () => activeTurns,
          queuedCount: (sid: string) => turnQueue.get(sid)?.length ?? 0,
        } satisfies GatewayBridge,
        getConfig: () => cfg.current().config,
      });
      gwCtl = created;
    }
    return gwCtl;
  };
  // Honour [gateway] autoStart in global config at boot.
  const autoStartGateway = (g?: { autoStart?: boolean } | undefined) => {
    if (!g?.autoStart) return;
    setTimeout(() => {
      void gateway()
        .start({ config: cfg.current().config.gateway })
        .catch((e) =>
          process.stderr.write(
            `fox-agent: gateway autoStart failed: ${(e as Error)?.message ?? e}\n`,
          ),
        );
    }, 50);
  };
  autoStartGateway(cfg.current().config.gateway);
  /** sessionId -> connections that want every turn event on that session */
  const subs = new Map<string, Set<Conn>>();
  /** sessionId -> the connection whose `attach` installed the current host */
  const hostOwner = new Map<string, Conn>();

  /**
   * A UiBridge backed by the connection that asked for the turn: a tool's
   * question becomes a `ui` REQUEST on that client's link, answered by the
   * client's own wizard. This is what keeps `question` working when the turn
   * runs here instead of in the TUI's process.
   *
   * Only built when the client declared a bridge (`ui: true`). Without one the
   * bridge is undefined and the tool takes its headless path, exactly as before.
   */
  const remoteUi = (conn: Conn, sessionId: string): UiBridge | undefined => {
    const ask = async (
      op: string,
      title: string,
      extra: Record<string, unknown>,
    ): Promise<unknown> => {
      // Bounded: a client that never answers (a wedged window, a front end
      // that forgot its bridge) must not pin the turn forever. A timeout is a
      // cancel, the same answer as a dismissed wizard.
      const res = (await conn.link.request(
        { method: "ui", sessionId, op, title, ...extra },
        600_000,
      )) as { ok?: boolean; value?: unknown } | { error?: string } | undefined;
      if (!res) return undefined;
      // A refusal (the client's bridge was detached, or it has no bridge for
      // this session) comes back as `{ error }`; treat it like a cancel.
      if ("error" in res && typeof res.error === "string") return undefined;
      if ("ok" in res && res.ok === true) return res.value;
      return undefined;
    };
    return {
      select: async (title, options, opts) =>
        (await ask("select", title, { options, ...(opts ? { opts } : {}) })) as
          string | undefined,
      input: async (title, opts) =>
        (await ask("input", title, opts ? { opts } : {})) as string | undefined,
      wizard: async (title, steps) =>
        (await ask("wizard", title, { steps: steps as UiStep[] })) as
          Record<string, string> | undefined,
    };
  };

  const subscribe = (conn: Conn, sessionId: string) => {
    conn.sessions.add(sessionId);
    let set = subs.get(sessionId);
    if (!set) subs.set(sessionId, (set = new Set()));
    set.add(conn);
  };

  /** Broadcast one turn event to every subscriber of the session (and the asker). */
  // In-process listeners (the daemon-hosted web gateway): they receive the
  // exact same broadcasts socket clients get, with zero socket hop.
  const localSubs = new Map<
    string,
    Set<(payload: Record<string, unknown>) => void>
  >();

  const publish = (
    sessionId: string,
    payload: Record<string, unknown>,
    asker?: Conn,
  ) => {
    const msg = { sessionId, ...payload };
    for (const c of subs.get(sessionId) ?? []) c.link.notify(msg);
    // the client that asked for the turn sees its own events even if it never
    // subscribed (a one-shot `-p` run has no reason to subscribe first)
    if (asker && !subs.get(sessionId)?.has(asker)) asker.link.notify(msg);
    for (const fn of localSubs.get(sessionId) ?? []) {
      try {
        fn(msg);
      } catch {}
    }
  };

  // The steer queue is process memory, so a window cannot read it from SQLite;
  // whenever it changes shape (a steer pushed, a turn claiming it) the new
  // queue is PUSHED to every subscriber. Without this a dock that drew
  // "steering 1/1" kept the row after the text had already been delivered —
  // it only cleared on a poll the TUI does not run for a session it created or
  // switched to (peekRefresh lives in the boot-time mirror timer).
  let bootReplay = false;

  owner.onSteerChange = (sessionId, steers) => {
    // Steers are process memory in TurnOwner and were lost on a daemon restart:
    // the message the user watched land in the dock just vanished, with the
    // turn it was steering carrying on without it. Mirror the queue to disk the
    // same way `persistQueue` does for turns; the boot sweep replays it.
    //
    // Suppressed while the boot replay is in flight: the marker on disk still
    // holds the COMPLETE queue and `owner.steer` re-adds one entry at a time,
    // so writing the intermediate state would replace it with a prefix (a crash
    // mid-loop would then lose the rest).
    if (!bootReplay) recordSteers(sessionId, steers);
    publish(sessionId, { type: "steers", steers });
  };

  /** Push "a turn started/ended on this session" (plus queued count) to every subscribed window. */
  const pushRunning = (sessionId: string, running: boolean) =>
    publish(sessionId, {
      type: "running",
      running,
      queued: turnQueue.get(sessionId)?.length ?? 0,
    });

  /**
   * The turn bridge for a host-sink turn — one core dispatched from the steer
   * queue (a steered message, a landed background result), so there is no
   * client-requested turnId to carry. Subscribers still need one: every
   * broadcast consumer keys its live render on the id, and the TUI in
   * particular treated a missing id as "same turn as whatever was already
   * rendering" (a `""` sentinel), which re-ran beginTurnRender on every chunk —
   * the transcript arrived as un-assembled blocks until the turn ended.
   *
   * The host's sink, onTurnStart and onTurnEnd are called by core around one
   * dispatch, so minting here gives the whole turn one stable id AND guarantees
   * a `turn_end` terminator even when the turn throws before emitting `done`
   * (steer.ts's catch path requeues and calls onTurnEnd("error") — without a
   * terminator a subscriber stayed stuck in "rendering" until the next turn).
   */
  function hostTurnBridge(sessionId: string) {
    let turnId = "";
    return {
      next() {
        turnId = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      },
      sink(ev: AgentEvent) {
        publish(sessionId, { type: "event", turnId, event: ev });
      },
      end(reason: string) {
        publish(sessionId, { type: "turn_end", turnId, reason });
      },
    };
  }

  /**
   * One queued turn request. A second request for a busy session is NOT
   * refused — every window has the same rights — it waits here and runs the
   * moment the session is free, so two turns never interleave one transcript.
   */
  interface PendingTurn {
    turnId: string;
    /** undefined for in-process callers (the daemon-hosted gateway) */
    conn?: Conn;
    msg: Record<string, unknown>;
    /** Direct UiBridge (in-process callers); socket clients use `msg.ui`. */
    ui?: UiBridge;
  }
  const turnQueue = new Map<string, PendingTurn[]>();

  /**
   * Mirror one session's live queue to disk so a daemon that dies between two
   * turns resumes the waiting messages too. Only the wire `msg` is stored:
   * a `conn`/`ui` handle is process memory and cannot come back.
   */
  function persistQueue(sessionId: string): void {
    // Same reason as the steer marker above: during the boot replay the file a
    // session's queue was read from is still the authoritative whole list.
    if (bootReplay) return;
    const q = turnQueue.get(sessionId) ?? [];
    recordQueue(
      sessionId,
      q.map((p) => ({
        sessionId,
        turnId: p.turnId,
        text: typeof p.msg.text === "string" ? p.msg.text : "",
        msg: p.msg,
      })),
    );
  }

  /**
   * Enqueue (or start immediately) one turn on a session. Shared by socket
   * clients (`method: "turn"`) and the in-process gateway, so there is ONE
   * queue and one serialisation point per session.
   */
  function enqueueTurn(args: {
    turnId?: string;
    sessionId: string;
    text: string;
    msg?: Record<string, unknown>;
    ui?: UiBridge;
  }): { turnId: string; queued: number } {
    const turnId =
      args.turnId ??
      `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const pending: PendingTurn = {
      turnId,
      msg: {
        sessionId: args.sessionId,
        text: args.text,
        ...(args.msg ?? {}),
      },
      ...(args.ui ? { ui: args.ui } : {}),
    };
    if (
      owner.turnRunning(args.sessionId) ||
      (turnQueue.get(args.sessionId)?.length ?? 0) > 0
    ) {
      const q = turnQueue.get(args.sessionId) ?? [];
      q.push(pending);
      turnQueue.set(args.sessionId, q);
      persistQueue(args.sessionId);
      pushRunning(args.sessionId, owner.turnRunning(args.sessionId));
      return { turnId, queued: q.length };
    }
    void startRemoteTurn(pending);
    return { turnId, queued: 0 };
  }

  /** Drive one turn a client asked for and broadcast its events. */
  async function startRemoteTurn(pending: PendingTurn): Promise<void> {
    const { turnId, msg } = pending;
    const sessionId = String(msg.sessionId ?? "");
    const text = String(msg.text ?? "");
    // A client that ships its own provider/config keeps them (TUI per-session
    // model); a client that omits them (a daemon-hosted server) gets the
    // daemon's live config with project instructions from the SESSION's cwd.
    const sessionCwd = getSession(sessionId)?.cwd;
    const provider =
      (msg.provider as ProviderConfig | undefined) ?? cfg.current().provider;
    const config =
      (msg.config as Config | undefined) ?? cfg.configFor(sessionCwd);
    if (!turnId || !sessionId || !provider) return;
    // A steered turn core started in the gap may hold the session now: put the
    // request back at the FRONT so clients keep the order they asked in. The
    // marker is rewritten too — this is a queue mutation like any other, and a
    // crash right after would otherwise lose a turn that had just been accepted.
    if (owner.turnRunning(sessionId)) {
      const q = turnQueue.get(sessionId) ?? [];
      q.unshift(pending);
      turnQueue.set(sessionId, q);
      persistQueue(sessionId);
      pushRunning(sessionId, true);
      return;
    }
    const ctl = new AbortController();
    // Durable marker: if this process dies or is reloaded mid-turn, the next
    // daemon boot resumes the session as a continuation turn (see the resume
    // sweep at the bottom of runOwnerDaemon). Cleared in the finally below, so
    // a turn that ends normally leaves nothing behind.
    recordInflight({
      sessionId,
      turnId,
      text,
      startedAt: Date.now(),
      ...(typeof msg.source === "string" ? { source: msg.source } : {}),
    });
    // The owner's abortTurn() reads this map; runTurnCore itself never
    // registers a controller — whoever starts a turn must.
    owner.adoptTurnController(sessionId, ctl);
    if (pending.conn) subscribe(pending.conn, sessionId);
    let reason = "error";
    activeTurns++;
    cancelIdleForTurn();
    pushRunning(sessionId, true);
    try {
      for await (const ev of runTurnCore(
        sessionId,
        provider,
        text,
        ctl.signal,
        {
          owner,
          config,
          // a client ships only its config; the per-turn knobs the facade
          // normally copies out of it are derived here so a routed turn
          // behaves exactly like the in-process one it replaced
          maxSteps: config?.maxSteps,
          retryLimit: config?.retryLimit,
          compactWarnAt: config?.compactWarnAt,
          compactCtxOnlyAt: config?.compactCtxOnlyAt,
          projectInstructions: config?.projectInstructions,
          excludeTools: Array.isArray(msg.excludeTools)
            ? (msg.excludeTools as string[])
            : undefined,
          ui:
            pending.ui ??
            (msg.ui === true && pending.conn
              ? remoteUi(pending.conn, sessionId)
              : undefined),
          source:
            typeof msg.source === "string" ? (msg.source as string) : "owner",
          lockKind:
            typeof msg.lockKind === "string"
              ? (msg.lockKind as string)
              : undefined,
          ...(typeof msg.continuationParentId === "string"
            ? { continuationParentId: msg.continuationParentId }
            : {}),
          ...(typeof msg.prefill === "string" && msg.prefill
            ? { prefill: msg.prefill }
            : {}),
          // `@path` media mentions ride the turn request; base64 in JSON on a
          // local unix socket, which has no practical frame cap
          ...(Array.isArray(msg.media) && msg.media.length
            ? { media: msg.media as MediaPart[] }
            : {}),
        },
      )) {
        if (ev.type === "done") reason = ev.reason;
        publish(
          sessionId,
          { type: "event", turnId, event: ev },
          pending.conn,
        );
      }
    } catch (e) {
      reason = `error ${(e as Error).message ?? e}`;
      publish(
        sessionId,
        { type: "error", turnId, message: reason },
        pending.conn,
      );
    } finally {
      clearInflight(sessionId);
      activeTurns--;
      publish(
        sessionId,
        { type: "turn_end", turnId, reason },
        pending.conn,
      );
      pushRunning(sessionId, false);
      pumpQueue(sessionId);
      // The window may already be gone (a turn keeps running after its client
      // disconnects): start the idle clock now that the session is really quiet.
      armIdleAfterTurn();
      if (steppingDown && activeTurns === 0)
        setTimeout(() => process.exit(0), 10);
      maybeSwap();
    }
  }

  /**
   * Start the next queued turn for a session, on a macrotask so it lands after
   * whatever ended the previous one (a steered turn core just dispatched, the
   * `turn_end` publish) has settled.
   */
  const pumpQueue = (sessionId: string) => {
    setTimeout(() => {
      if (steppingDown) return;
      if (owner.turnRunning(sessionId)) return; // a steered turn holds the session; its end pumps again
      const q = turnQueue.get(sessionId);
      const next = q?.shift();
      if (!next) {
        turnQueue.delete(sessionId);
        clearQueue(sessionId);
        return;
      }
      if (q && !q.length) turnQueue.delete(sessionId);
      persistQueue(sessionId);
      void startRemoteTurn(next);
    }, 0);
  };

  // `inflight` counts requests being handled right now (including MCP calls);
  // `activeTurns` counts turns running on the owner (one a client asked for, or
  // one core dispatched from the steer queue). A reload waits for `activeTurns`
  // to reach 0 and for nothing else: a running turn is never cut off by a code
  // swap.
  let inflight = 0;
  let activeTurns = 0;
  let reloading = false;
  let reloadPending = false;
  /** This process is no longer the one at the public socket path: wind down and exit. */
  let steppingDown = false;
  // The build this process booted with — a reload that sees the same id would
  // exec onto identical code, so it answers `reloaded: false` unless forced.
  const bootBuild = daemonBuildId();

  /**
   * Swap this owner onto the binary on disk: mark, unlink, execve.
   *
   * Only called when no turn is running (see `maybeSwap`), so nothing is cut
   * off. The marker goes down FIRST so a client that finds the socket gone
   * waits for the reload instead of spawning a second owner.
   *
   * The MCP children are closed and awaited first: they are this process's
   * children, and an execve would otherwise orphan a child that ignores the
   * polite close. The language servers are this process's children too: turns
   * run HERE, so the edit tool's `diagnose` call spawns them in this process,
   * not in the window that typed the message. An execve would leave them to
   * notice their stdio closed on their own, which a server that never finished
   * its handshake does not do — hence the same polite close as MCP.
   *
   * execve keeps the PID, so the marker's pid stays valid across the swap and
   * the new process (same runOwnerDaemon) rewrites the phase to `ready`.
   */
  const swapNow = () => {
    writeReloadMarker(OWNER_RELOAD_MARKER, {
      phase: "starting",
      pid: process.pid,
    });
    void (async () => {
      // One macrotask before anything is torn down: the reload ACK is written
      // by the request loop AFTER this function returns, and an immediate
      // unlink + execve would cut it off — the client would see a closed link
      // instead of `reloaded: true`.
      await Bun.sleep(25);
      try {
        rmSync(sockPath, { force: true });
      } catch {}
      // Only short requests can still be in flight (turns are zero by
      // construction): a bounded wait keeps the swap prompt.
      const deadline = Date.now() + 5_000;
      while (inflight > 0 && Date.now() < deadline) await Bun.sleep(10);
      try {
        srv.close();
      } catch {}
      // AWAIT the MCP children: execve races a detached close, so a child that
      // ignores the polite close (chrome-devtools) outlived the swap. Bounded
      // per server by MCP_CLOSE_TIMEOUT_MS, which still fits in RELOAD_WAIT_MS.
      await mcp.close().catch(() => {});
      // Turns run in this process, so its language servers do too. Closing them
      // here is what keeps an execve from orphaning an idle tsserver whose
      // stdin it would otherwise just inherit.
      await shutdownLsp().catch(() => {});
      // A reload that could not happen leaves this process with no listen
      // socket at all, so there is nothing left for it to serve: write the
      // marker clients poll on and exit, and the next client spawns a fresh
      // owner rather than talking to a zombie.
      const fail = () => {
        writeReloadMarker(OWNER_RELOAD_MARKER, {
          phase: "failed",
          pid: process.pid,
        });
        setTimeout(() => process.exit(1), 10);
      };
      // canExecve, not a typeof: on win32 Bun defines process.execve and it
      // THROWS when called, so the typeof probe fell through to the try/catch
      // below and tore the daemon down for a reload that could never happen.
      if (!canExecve()) {
        fail();
        return;
      }
      const execve = process.execve!;
      const { command, args } = ownerDaemonArgv(
        sockPath,
        cfg.current().path,
      );
      // Daemon-shaped argv (no `-c <sessionId>`): built in core/restart.ts so the
      // spawner's shape and the reload's cannot drift.
      try {
        execve.call(
          process,
          command,
          [command, ...args],
          process.env as Record<string, string>,
        );
      } catch {
        // Bun throws (ENOENT/EACCES/…) rather than returning on failure, so a
        // bare call left an unhandled rejection: the daemon died without ever
        // writing the `failed` marker clients wait on.
        fail();
        return;
      }
      // execve only RETURNS on failure in some runtimes
      fail();
    })();
  };

  /** Swap if a reload is pending AND the session is quiet. Called on every turn end too. */
  const maybeSwap = () => {
    if (!reloadPending || reloading || steppingDown) return;
    if (activeTurns > 0) return; // keep serving; swap when the turn ends
    reloading = true;
    reloadPending = false;
    swapNow();
  };

  const scheduleReload = () => {
    if (reloading) return;
    reloadPending = true;
    maybeSwap();
  };

  const srv = createServer((sock) => {
    // `srv` is assigned below; scheduleReload only runs once a request arrives,
    // long after the server exists.
    const link = new Link(sock, async (msg) => {
      const method = String(msg.method ?? "");
      const sessionId = typeof msg.sessionId === "string" ? msg.sessionId : "";

      if (method === "ping") {
        // `build` is the identity of the code THIS process actually booted —
        // `bootBuild`, not a fresh daemonBuildId(): after a rebuild the files on
        // disk are new while this process still runs the old code, and a fresh
        // id would claim the swap had already happened. A client compares it
        // with the build on disk and asks for a reload when they differ — the
        // upgrade path without a manual pkill.
        return {
          ok: true,
          pid: process.pid,
          proto: OWNER_PROTO,
          build: bootBuild,
          configHash: cfg.current().hash,
        };
      }

      if (method === "config.get") {
        const snap = cfg.current();
        const cwd = typeof msg.cwd === "string" ? msg.cwd : undefined;
        return {
          ok: true,
          config: cfg.configFor(cwd ?? undefined),
          provider: snap.provider,
          path: snap.path,
          hash: snap.hash,
        };
      }

      if (method === "config.set") {
        const values = msg.values;
        if (!values || typeof values !== "object" || Array.isArray(values))
          return { ok: false, error: "config.set requires values: { key: value }" };
        const del = Array.isArray(msg.delete)
          ? (msg.delete as unknown[]).filter((x): x is string => typeof x === "string")
          : [];
        return await cfg.set(values as Record<string, unknown>, del);
      }

      if (method === "config.reload") {
        return await cfg.reload("ipc", { plugins: msg.plugins !== false });
      }

      if (method === "reload") {
        // A platform that cannot re-exec (win32: Bun exposes process.execve but
        // it throws) must DECLINE here, before anything is scheduled — the old
        // path scheduled the swap, closed the socket and the MCP children, and
        // only then found out, leaving the daemon dead mid-reload.
        if (!canExecve()) {
          return {
            ok: false,
            error: "this owner cannot reload on this platform (no execve)",
            proto: OWNER_PROTO,
          };
        }
        // An unchanged build id is a no-op unless forced. The exec drops every
        // attached host and steer queue in the TurnOwner (they live only in
        // this process), so the swap waits for the running turns to drain
        // (`maybeSwap`); a turn is never cut off by it.
        if (msg.force !== true && daemonBuildId() === bootBuild) {
          return { ok: true, reloaded: false, proto: OWNER_PROTO };
        }
        scheduleReload();
        // `reloading` is true only when the swap actually started now. If a
        // turn holds it back, say so: the client must keep its live link
        // instead of waiting on a `starting` marker that does not exist yet.
        return {
          ok: true,
          reloaded: true,
          proto: OWNER_PROTO,
          ...(reloading ? {} : { deferred: true }),
        };
      }

      // Counted so a reload drains instead of cutting a live request off.
      inflight++;
      try {
        // MCP: the children live in this process now (`mcp/pool.ts`). Counted
        // in `inflight` like any other request, so a swap waits for a call.
        if (isMcpMethod(method)) {
          try {
            return await mcp.handle(conn.id, msg, (m) => conn.link.send(m));
          } finally {
            touchMcpIdle();
          }
        }

        if (method === "subscribe") {
          if (sessionId) subscribe(conn, sessionId);
          // Seed the caller with the session's live state so a window that just
          // attached (or re-attached) needs no poll: push takes over from here.
          return {
            ok: true,
            running: sessionId ? owner.turnRunning(sessionId) : false,
            steers: sessionId ? owner.peekSteer(sessionId) : [],
          };
        }

        if (method === "unsubscribe") {
          conn.sessions.delete(sessionId);
          subs.get(sessionId)?.delete(conn);
          return { ok: true };
        }

        if (method === "turn") {
          const turnId = String(msg.turnId ?? "");
          if (!turnId || !sessionId)
            throw new Error("turn requires turnId and sessionId");
          if (steppingDown)
            throw new Error("this owner is stepping down — reconnect");
          subscribe(conn, sessionId);
          const pending = { turnId, conn, msg };
          // A turn already running on this session (or one already queued) is
          // NOT a refusal: every window has the same rights, so the text waits
          // its turn and runs the moment the session is free. Serialising per
          // session is what keeps one transcript from interleaving.
          if (
            owner.turnRunning(sessionId) ||
            (turnQueue.get(sessionId)?.length ?? 0) > 0
          ) {
            const q = turnQueue.get(sessionId) ?? [];
            q.push(pending);
            turnQueue.set(sessionId, q);
            persistQueue(sessionId);
            pushRunning(sessionId, true);
            return { ok: true, proto: OWNER_PROTO, queued: q.length };
          }
          void startRemoteTurn(pending);
          return { ok: true, proto: OWNER_PROTO };
        }

        if (method === "abort") return { ok: abortSession(sessionId) };

        if (method === "steer") {
          owner.steer(sessionId, String(msg.text ?? ""));
          return { ok: true };
        }

        if (method === "peek") return { steers: owner.peekSteer(sessionId) };

        // Pull the newest parked steer back out of the queue, so any window can
        // take its message back before the turn claims it.
        if (method === "withdraw")
          return { text: owner.withdrawSteer(sessionId) ?? null };

        if (method === "running")
          return { running: owner.turnRunning(sessionId) };

        if (method === "attach") {
          // A client that wants steered/continuation turns streamed to it: the
          // host's sink forwards every turn event to every subscriber, so a
          // steered turn started by core is visible to ALL windows on the session.
          const provider = msg.provider as ProviderConfig | undefined;
          if (!provider) throw new Error("attach requires provider");
          const bridge = hostTurnBridge(sessionId);
          const host: SessionHost = {
            provider: () => provider,
            config: () => msg.config as Config | undefined,
            excludeTools: Array.isArray(msg.excludeTools)
              ? (msg.excludeTools as string[])
              : undefined,
            ui: msg.ui === true ? remoteUi(conn, sessionId) : undefined,
            sink: (ev) => bridge.sink(ev),
            // A steered turn started by core counts toward the reload drain
            // exactly like one a client asked for.
            onTurnStart: (text) => {
              bridge.next();
              recordInflight({
                sessionId,
                turnId: "host",
                text,
                startedAt: Date.now(),
                source: "host",
              });
              activeTurns++;
              cancelIdleForTurn();
              pushRunning(sessionId, true);
            },
            onTurnEnd: (reason) => {
              bridge.end(reason);
              clearInflight(sessionId);
              activeTurns--;
              pushRunning(sessionId, false);
              pumpQueue(sessionId);
              armIdleAfterTurn();
              if (steppingDown && activeTurns === 0)
                setTimeout(() => process.exit(0), 10);
              maybeSwap();
            },
          };
          owner.attachHost(sessionId, host);
          hostOwner.set(sessionId, conn);
          subscribe(conn, sessionId);
          return { ok: true };
        }

        if (method === "detach") {
          // Only the connection that OWNS the host may detach it. Two windows
          // can be attached to one session; the later attach wins the host,
          // and the earlier window switching away must not tear the newer
          // window's host down under it.
          if (hostOwner.get(sessionId) === conn) {
            owner.detachHost(sessionId);
            hostOwner.delete(sessionId);
          }
          conn.sessions.delete(sessionId);
          subs.get(sessionId)?.delete(conn);
          if (subs.get(sessionId)?.size === 0) subs.delete(sessionId);
          return { ok: true };
        }

        if (method === "sessionEnd") {
          // Only the session-scoped cleanup (plugin hooks, pty/tmux, repl), and
          // only when nothing is still using the session: a window switching
          // away must not kill the tmux a turn (in this or another window) is
          // still running in. MCP and LSP are process-wide singletons — closing
          // them here would take every other session's tools down with it.
          if (
            owner.turnRunning(sessionId) ||
            owner.hasPending(sessionId) ||
            (subs.get(sessionId)?.size ?? 0) > 1
          ) {
            return { ok: true, skipped: true };
          }
          await sessionTeardown(sessionId);
          return { ok: true };
        }

        if (method === "release") {
          const left = owner.releaseSteer(sessionId);
          // `releaseSteer` returns the undelivered text per its contract, but
          // the drain has already cleared the marker. The reply is then the
          // only copy left, and a client that dies before reading it loses the
          // user's message for good. Keep a durable copy so the next boot
          // replays it the same way a parked steer is replayed.
          if (left.length) recordSteers(sessionId, left);
          return { left };
        }

        if (method === "gateway.status") return { ok: true, ...gateway().status() };

        if (method === "gateway.start")
          return {
            ok: true,
            ...(await gateway().start({
              port: typeof msg.port === "number" ? msg.port : undefined,
              hostname:
                typeof msg.hostname === "string" ? msg.hostname : undefined,
            })),
          };

        if (method === "gateway.stop")
          return { ok: true, ...(await gateway().stop()) };

        if (method === "shutdown") {
          // Close the MCP children and language servers before exiting: a
          // hard process.exit left wedged MCP children orphaned (the reload
          // path does close them first).
          setTimeout(() => {
            void (async () => {
              try {
                const { closeMcpAwait } = await import("../mcp/client.ts");
                await closeMcpAwait();
              } catch {}
              try {
                await shutdownLsp();
              } catch {}
              process.exit(0);
            })();
          }, 10);
          return { ok: true };
        }

        throw new Error(`unknown owner method ${method}`);
      } finally {
        inflight--;
      }
    });
    const conn: Conn = {
      link,
      sock,
      id: `c${nextConnId++}`,
      sessions: new Set(),
    };
    conns.add(conn);
    cancelMcpIdle(); // a window is here: keep the MCP children warm
    cancelLspIdle(); // and the language servers warm too

    const drop = () => {
      conns.delete(conn);
      // Forget what this connection declared: a server only it named is pruned.
      mcp.dropConn(conn.id);
      // Last window gone: reap the children after the idle window, not now —
      // the next window to open should not pay a 30-45 s handshake. Same for
      // the language servers: turns ran here, so they are this process's
      // children and a daemon that is always on would otherwise hold one
      // tsserver per project root forever.
      if (conns.size === 0) armIdleAfterTurn();
      for (const s of conn.sessions) {
        subs.get(s)?.delete(conn);
        if (subs.get(s)?.size === 0) subs.delete(s);
      }
      conn.sessions.clear();
      // A window closing must NOT stop work: a turn it asked for (or a steered
      // turn) keeps running on the owner, and any queued steers still get their
      // turn — that is the whole point of one owner process. So the host is NOT
      // detached on disconnect; it is only dropped once nothing is left running
      // on that session and no window is subscribed to it any more. A dead
      // connection simply receives no events (publish skips it), and a `ui`
      // question from the turn falls back to its headless path rather than
      // blocking.
      for (const [s, ownerConn] of hostOwner) {
        if (ownerConn !== conn) continue;
        if (owner.turnRunning(s) || owner.hasPending(s)) continue; // let the work finish
        if ((subs.get(s)?.size ?? 0) > 0) continue; // other windows are still watching
        owner.detachHost(s);
        hostOwner.delete(s);
      }
    };
    sock.on("close", drop);
    sock.on("error", drop);
  });

  // ONE owner per FOX_AGENT_HOME, even when two clients spawn at the same
  // instant.
  //
  // Binding the public path directly cannot be made race-free: another daemon
  // can remove the socket file between our probe and our bind, leaving us
  // listening on an unlinked inode — alive, possibly holding turns, and
  // unreachable by any client. That is the "someone else is driving my session"
  // failure. So: bind a PRIVATE path and atomically `rename` it onto the public
  // one. Rename is atomic and last-writer-wins, so exactly one daemon's inode
  // ends up at the public path.
  const privPath = `${sockPath}.${process.pid}`;
  try {
    if (existsSync(privPath)) rmSync(privPath, { force: true });
  } catch {}
  await new Promise<void>((resolve, reject) => {
    srv.once("error", (e: NodeJS.ErrnoException) => {
      if (e.code === "EADDRINUSE") process.exit(0);
      reject(e);
    });
    srv.listen(privPath, resolve);
  });
  try {
    renameSync(privPath, sockPath);
  } catch {
    // could not take the name: we are unusable, let the winner serve
    process.exit(0);
  }
  // Owner-only: the socket allows full tool access and config.get returns the
  // provider apiKey. umask 022 gives 0755 (safe only on Linux where connect
  // requires write, ignored on macOS/BSD), 002 gives 0775 (group-connectable).
  try {
    chmodSync(sockPath, 0o600);
  } catch {}

  /** Step down: we lost the public socket path to a younger owner. Finish the
   *  turns we hold (their clients are still connected to us) and then exit, so
   *  the next dial lands on the winner. */
  /**
   * Abort the running turn for `sessionId`. Queued (non-steer) turns are KEPT
   * and start once the aborted turn finishes — stopping a reply must not eat
   * messages the user queued behind it. Shared by socket `abort` and the gateway.
   */
  function abortSession(sessionId: string): boolean {
    const ok = owner.abortTurn(sessionId, "cancelled");
    // A queued turn exists while the aborted turn unwinds: nothing else will
    // pump it until the running turn's `turn_end` fires, which does pumpQueue
    // itself. The queue depth is re-pushed so the UI keeps showing it.
    if (turnQueue.get(sessionId)?.length) pushRunning(sessionId, owner.turnRunning(sessionId));
    return ok;
  }

  /** Attach a steered-turn host for `sessionId` — shared by gateway and socket attach. */
  function attachSessionHost(opts: {
    sessionId: string;
    provider: () => ProviderConfig;
    config: () => Config | undefined;
    ui?: UiBridge;
    excludeTools?: string[];
  }): () => void {
    const { sessionId } = opts;
    const bridge = hostTurnBridge(sessionId);
    const host: SessionHost = {
      provider: opts.provider,
      config: opts.config,
      excludeTools: opts.excludeTools,
      ui: opts.ui,
      sink: (ev) => bridge.sink(ev),
      onTurnStart: (text) => {
        bridge.next();
        recordInflight({
          sessionId,
          turnId: "host",
          text,
          startedAt: Date.now(),
          source: "host",
        });
        activeTurns++;
        cancelIdleForTurn();
        pushRunning(sessionId, true);
      },
      onTurnEnd: (reason) => {
        bridge.end(reason);
        clearInflight(sessionId);
        activeTurns--;
        pushRunning(sessionId, false);
        pumpQueue(sessionId);
        armIdleAfterTurn();
        if (steppingDown && activeTurns === 0)
          setTimeout(() => process.exit(0), 10);
        maybeSwap();
      },
    };
    owner.attachHost(sessionId, host);
    return () => owner.detachHostIf(sessionId, host);
  }

  function detachSessionHost(sessionId: string): void {
    owner.detachHost(sessionId);
  }

  const stepDown = () => {
    if (steppingDown) return;
    steppingDown = true;
    try {
      srv.close();
    } catch {}
    void gwCtl?.close();
    if (activeTurns === 0 && inflight === 0)
      setTimeout(() => process.exit(0), 10);
  };

  /**
   * Arm the MCP/LSP idle timers — but only once no turn is running.
   *
   * The last window can disconnect while a turn it asked for keeps running
   * (that is deliberate: work is never cut off by a window closing). Arming the
   * timers right then would let the reaper fire mid-turn — `touchMcpIdle`'s
   * 10 minutes and the turn's own edits racing. The turn-end paths call this
   * instead, so the clock starts when the session really is quiet.
   */
  function armIdleAfterTurn(): void {
    if (conns.size === 0 && activeTurns === 0) {
      touchMcpIdle();
      touchLspIdle();
    }
  }

  /** A turn started: the idle clock must not run under it. */
  function cancelIdleForTurn(): void {
    cancelMcpIdle();
    cancelLspIdle();
  }

  /** Does the public socket path answer with OUR pid? */
  const stillOwnsPath = async (): Promise<boolean> => {
    const link = await connectIpc(sockPath);
    if (!link) return false;
    try {
      const pong = (await link.request({ method: "ping" }, 2_000)) as
        { pid?: number } | undefined;
      return pong?.pid === process.pid;
    } finally {
      link.sock.destroy();
    }
  };

  // A racer can rename over us a moment after we renamed over it; checking
  // periodically is what converges to exactly one surviving daemon. Skipped
  // while a reload is in flight (the socket is intentionally gone then).
  const checkTimer = setInterval(() => {
    if (steppingDown || reloading || reloadPending) return;
    void stillOwnsPath().then((mine) => {
      if (!mine) stepDown();
    });
  }, OWNER_CHECK_MS);
  checkTimer.unref?.();

  // This process may BE an owner that just exec'd itself to reload: the marker
  // still says `starting` from the previous life (execve keeps the PID), so
  // flip it to `ready`. Clients waiting on it can stop waiting and connect.
  const reloaded = readReloadMarker(OWNER_RELOAD_MARKER);
  if (
    reloaded &&
    reloaded.pid === process.pid &&
    reloaded.phase === "starting"
  ) {
    writeReloadMarker(OWNER_RELOAD_MARKER, {
      pid: reloaded.pid,
      phase: "ready",
    });
  }

  // A turn that was in flight when the previous daemon died (crash, execve
  // reload, kill) left its marker on disk. Resume it as a continuation turn so
  // the session keeps running until someone interrupts it or it finishes —
  // the rows already appended are answered, and no user message is duplicated
  // (a continuation starts from the last landed message, see runTurnCore).
  const resumeInflight = () => {
    for (const t of bootInflight) {
      const session = getSession(t.sessionId);
      if (!session || owner.turnRunning(t.sessionId)) {
        if (!session) clearInflight(t.sessionId);
        continue;
      }
      const last = lastMessage(t.sessionId);
      // The user row may never have landed: the marker is written before
      // `runTurnCore` appends it, so a daemon killed in that window left a
      // marker whose `text` is the ONLY copy of what the user typed. Resuming
      // as a continuation answered whatever old message happened to be last
      // (and dropped the prompt outright when the session had no messages
      // yet). Compare TEXT: if it did not land, run it as a NORMAL turn so
      // the user node is written now.
      //
      // `created_at >= startedAt` also counts as landed: a `beforeInput` hook
      // may have rewritten the prompt, so the row's content no longer equals
      // the marker's raw text — but a row written during this turn means the
      // input did land, and answering it twice would duplicate the message.
      const landed =
        !!last &&
        (last.created_at >= t.startedAt ||
          (last.role === "user" && last.content === t.text));
      if (!landed && !t.text) {
        clearInflight(t.sessionId);
        continue;
      }
      // Resume as a CONTINUATION of the last landed message: the user text is
      // already in the transcript, so a normal turn would append it twice. A
      // continuation starts its step chain at that message and answers it.
      //
      // The provider/config come from the daemon's live config, with the
      // session's own recorded model/provider applied — a resumed turn must
      // hit the same endpoint the interrupted one did.
      const baseConfig = cfg.configFor(session.cwd);
      const sessionConfig = {
        ...baseConfig,
        model: session.model,
        provider: session.provider ?? baseConfig.provider,
      };
      const pending: PendingTurn = {
        turnId: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
        msg: {
          sessionId: t.sessionId,
          text: landed ? "" : t.text,
          provider: providerFromConfig(sessionConfig),
          config: sessionConfig,
          ...(landed && last ? { continuationParentId: last.id } : {}),
          source: t.source ?? "resume",
        },
      };
      void startRemoteTurn(pending).catch(() => clearInflight(t.sessionId));
    }
    // Replay what was WAITING behind those turns, in order. A queued turn is a
    // message the user already sent: dropping it on a restart looked like the
    // message was never accepted. Its `conn`/`ui` handle is gone (process
    // memory), so it runs like any turn a window that closed had asked for.
    //
    // `bootReplay` suppresses the marker rewrites for the whole sweep: the
    // files on disk hold the COMPLETE lists, while each `enqueueTurn`/`steer`
    // below only re-adds ONE entry. Without the flag the first entry rewrote
    // the file with a prefix of the queue, so a crash mid-loop lost the rest —
    // and the per-entry clearQueue/clearSteers deleted the file a session with
    // several entries still needed.
    bootReplay = true;
    try {
      const goneSessions = new Set<string>();
      for (const q of bootQueue) {
        if (!getSession(q.sessionId)) {
          if (!goneSessions.has(q.sessionId)) clearQueue(q.sessionId);
          goneSessions.add(q.sessionId);
          continue;
        }
        enqueueTurn({
          turnId: q.turnId,
          sessionId: q.sessionId,
          text: q.text,
          msg: q.msg,
        });
      }
      // Steered text parked on a session that was running when the daemon died.
      // TurnOwner keeps that queue in memory; without this replay the message
      // the user watched land in the dock simply vanished and the turn went on
      // without it. `steer` re-enters it through the one queue, so it starts a
      // turn when a window attaches (no host is attached this early, so it stays
      // parked and the marker stays on disk until it is delivered).
      for (const s of bootSteers) {
        if (!getSession(s.sessionId)) {
          if (!goneSessions.has(`steer:${s.sessionId}`))
            clearSteers(s.sessionId);
          goneSessions.add(`steer:${s.sessionId}`);
          continue;
        }
        owner.steer(s.sessionId, s.text);
      }
    } finally {
      bootReplay = false;
    }
    // The replayed lists are now live in memory; the markers must be rewritten
    // to match what actually got queued (a session that had three waiting turns
    // and accepted all three keeps all three on disk, one whose session is gone
    // keeps none). `persistQueue` is a no-op during the sweep, so this is the
    // one write that lands the settled state.
    for (const sid of new Set(bootQueue.map((q) => q.sessionId))) {
      if (turnQueue.get(sid)?.length) persistQueue(sid);
      else clearQueue(sid);
    }
    for (const sid of new Set(bootSteers.map((s) => s.sessionId))) {
      const left = owner.peekSteer(sid);
      if (left.length) recordSteers(sid, left);
      else clearSteers(sid);
    }
  };
  setTimeout(resumeInflight, 50);

  // A signal that shuts the daemon down cleanly (tests, a user killing it).
  for (const sig of ["SIGTERM", "SIGINT"] as const) {
    process.on(sig, () => {
      void gwCtl?.close().catch(() => {});
      cfg.close();
      // The language servers are our children: leaving them behind lets an
      // idle tsserver hold a project's worth of memory with no owner to reap it.
      void shutdownLsp().finally(() => process.exit(0));
    });
  }
  // Keep the process alive (the server does that) and let callers await run.
  await new Promise<void>(() => {});
}
