/**
 * Turn transport router (Phase 2 of PLAN-single-owner.md).
 *
 * A front end already consumes an `AsyncGenerator<AgentEvent>`; the owner
 * daemon yields the same stream over its socket. This picks which side runs a
 * turn and is otherwise invisible to the caller:
 *
 * - `ownerDaemon` is on, this process can start the daemon, and the turn needs
 *   nothing the daemon cannot provide → `runTurnRemote` (one owner writes).
 * - otherwise → `runTurnCore`, byte-for-byte the in-process path every test and
 *   every `ownerDaemon: false` run already takes.
 *
 * What keeps a turn in-process: `chat` (a test's scripted provider, or a
 * caller-supplied mock — the default `resolveChat` is fine since the daemon
 * resolves it itself), `registryOverride` / `pluginsOverride` (injected objects
 * cannot cross a socket), `excludeTools` (ACP's read-only mode; the daemon has
 * no per-request registry filter yet) and `ui` (the interactive question bridge
 * lives in the client's terminal).
 */
import type { AgentEvent } from "../core/events.ts";
import type { Config } from "../core/config.ts";
import type { ProviderConfig } from "../providers/types.ts";
import { resolveChat } from "../providers/index.ts";
import { canSelfExec } from "../core/selfexec.ts";
import { runTurnCore, type TurnOptions } from "../loop/turn.ts";
import { runTurnRemote } from "./client.ts";
import { ownerSocketPath } from "./daemon.ts";

export interface RoutedTurnOptions extends TurnOptions {
  config?: Config;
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
    opts.pluginsOverride !== undefined ||
    opts.excludeTools !== undefined ||
    opts.ui !== undefined
  );
}

export async function* runTurnRouted(
  sessionId: string,
  provider: ProviderConfig,
  text: string,
  signal?: AbortSignal,
  opts: RoutedTurnOptions = {},
): AsyncGenerator<AgentEvent> {
  const sockPath = opts.ownerSockPath;
  const remote =
    opts.config?.ownerDaemon === true &&
    (sockPath !== undefined || canSelfExec()) &&
    !needsLocalHost(opts);
  if (remote) {
    yield* runTurnRemote(sockPath ?? ownerSocketPath(), sessionId, provider, text, {
      signal,
      config: opts.config,
      source: opts.source,
      lockKind: opts.lockKind,
      ...(opts.continuationParentId ? { continuationParentId: opts.continuationParentId } : {}),
    });
    return;
  }
  yield* runTurnCore(sessionId, provider, text, signal, opts);
}
