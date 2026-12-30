/**
 * Turn transport router.
 *
 * A front end already consumes an `AsyncGenerator<AgentEvent>`; the owner
 * daemon yields the same stream over its socket. This picks which side runs a
 * turn and is otherwise invisible to the caller:
 *
 * - this process can start the daemon, and the turn needs nothing the daemon
 *   cannot provide -> `runTurnRemote` (one owner writes).
 * - otherwise -> `runTurnCore`, byte-for-byte the in-process path every test
 *   already takes.
 *
 * What keeps a turn in-process: `chat` (a test's scripted provider, or a
 * caller-supplied mock — the default `resolveChat` is fine since the daemon
 * resolves it itself) and `registryOverride` / `pluginsOverride` (injected
 * objects cannot cross a socket).
 *
 * `excludeTools` and `ui` are forwarded rather than forcing in-process: the
 * request carries the tool names to withhold, and the daemon answers a tool's
 * question by sending a `ui` REQUEST back over the client's link to the
 * bridge that client registered for the session. That is what keeps a TUI
 * turn under the owner daemon from losing the question wizard (and ACP's
 * read-only mode from falling off the owner path).
 */
import type { AgentEvent } from "../core/events.ts";
import type { Config } from "../core/config.ts";
import type { MediaPart, ProviderConfig } from "../providers/types.ts";
import { resolveChat } from "../providers/index.ts";
import { canSelfExec } from "../core/selfexec.ts";
import { runTurnCore, type TurnOptions } from "../loop/turn.ts";
import { runTurnRemote } from "./client.ts";
import { ownerSocketPath } from "./daemon.ts";

export interface RoutedTurnOptions extends TurnOptions {
  config?: Config;
  /** `@path` media attachments for the user message (forwarded on the wire). */
  media?: MediaPart[];
  /**
   * The caller's own turn id (the TUI generates one so its broadcast
   * subscription can recognise — and skip — the duplicate copy of a turn it is
   * rendering itself from the direct reply stream).
   */
  turnId?: string;
  /**
   * Test seam: name an existing owner socket explicitly. When set, the router
   * does not ask whether this process can self-exec (under `bun test` it never
   * can), so a suite can exercise the remote path against a spawned daemon.
   * Product callers never set it.
   */
  ownerSockPath?: string;
}

/** True when this turn must run in-process regardless of `ownerDaemon`. */
function needsLocalHost(opts: TurnOptions): boolean {
  return (
    (opts.chat !== undefined && opts.chat !== resolveChat) ||
    opts.registryOverride !== undefined ||
    opts.pluginsOverride !== undefined
  );
}

/**
 * `FOX_AGENT_OWNER_DAEMON=0` (also false/off) is the documented escape hatch
 * for a broken or mismatched owner: turns run in-process instead of dialling
 * the daemon. `src/cli/err.ts` tells the user to set it, so it must be read
 * here — the config field `ownerDaemon` is retired and ignored.
 */
function ownerDaemonDisabledByEnv(): boolean {
  const v = process.env.FOX_AGENT_OWNER_DAEMON?.trim().toLowerCase();
  return v === "0" || v === "false" || v === "off" || v === "no";
}

export async function* runTurnRouted(
  sessionId: string,
  provider: ProviderConfig,
  text: string,
  signal?: AbortSignal,
  opts: RoutedTurnOptions = {},
): AsyncGenerator<AgentEvent> {
  const sockPath = opts.ownerSockPath;
  // There is no in-process mode any more: every front end talks to the owner
  // daemon, which is what keeps one transcript writer per session. The two
  // exceptions are not a "mode": a caller-supplied chat mock or an injected
  // registry cannot cross a socket, so those turns (tests, the SDK) run here.
  const remote =
    (sockPath !== undefined || canSelfExec()) &&
    !needsLocalHost(opts) &&
    !ownerDaemonDisabledByEnv();
  if (remote) {
    yield* runTurnRemote(
      sockPath ?? ownerSocketPath(),
      sessionId,
      provider,
      text,
      {
        signal,
        config: opts.config,
        source: opts.source,
        lockKind: opts.lockKind,
        ...(opts.turnId ? { turnId: opts.turnId } : {}),
        ...(opts.continuationParentId
          ? { continuationParentId: opts.continuationParentId }
          : {}),
        ...(opts.media?.length ? { media: opts.media } : {}),
        ...(opts.excludeTools ? { excludeTools: opts.excludeTools } : {}),
        ...(opts.ui ? { ui: true } : {}),
      },
    );
    return;
  }
  yield* runTurnCore(sessionId, provider, text, signal, opts);
}
