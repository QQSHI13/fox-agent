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

/** True when this turn must run in-process regardless of the owner daemon. */
function needsLocalHost(opts: TurnOptions): boolean {
  return (
    (opts.chat !== undefined && opts.chat !== resolveChat) ||
    opts.registryOverride !== undefined ||
    opts.pluginsOverride !== undefined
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
  // There is no in-process mode: every front end talks to the owner daemon,
  // which is what keeps one transcript writer per session. The only exception
  // is a turn that cannot cross a socket — a caller-supplied chat mock or an
  // injected registry/plugins (tests, the SDK) — which runs here. There is no
  // flag or environment variable to turn the daemon off.
  const remote =
    (sockPath !== undefined || canSelfExec()) && !needsLocalHost(opts);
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
        ...(opts.continuationParentId !== undefined
          ? { continuationParentId: opts.continuationParentId }
          : {}),
        ...(opts.prefill ? { prefill: opts.prefill } : {}),
        ...(opts.media?.length ? { media: opts.media } : {}),
        ...(opts.excludeTools ? { excludeTools: opts.excludeTools } : {}),
        ...(opts.ui ? { ui: true } : {}),
      },
    );
    return;
  }
  yield* runTurnCore(sessionId, provider, text, signal, opts);
}
