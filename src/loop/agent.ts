// Back-compat facade over runTurnCore. The TUI and CLI call runTurn();
// tests and the SDK use runTurnCore directly for injection.
import type { MediaPart, ProviderConfig } from "../providers/types.ts";
import type { AgentEvent } from "../core/events.ts";
import type { Config } from "../core/config.ts";
import type { UiBridge } from "../core/ui.ts";
import { runTurnRouted } from "../owner/route.ts";
export { VERSION } from "./prompt.ts";

/** The trailing knobs a caller may set on one turn (everything is optional). */
export interface TurnExtra {
  /** answer a message that already landed — no user row is appended */
  continuationParentId?: string;
  /** the caller's own turn id, so its broadcast copy is skipped */
  turnId?: string;
  /** `@path` media attached to the user message this turn appends */
  media?: MediaPart[];
  /** assistant prefill for a continuation (see loop/continue.ts) */
  prefill?: string;
}

export async function* runTurn(
  sessionId: string,
  cfg: ProviderConfig,
  userText: string,
  signal?: AbortSignal,
  config?: Config,
  ui?: UiBridge,
  lockKind?: string,
  extra: TurnExtra = {},
): AsyncGenerator<AgentEvent> {
  yield* runTurnRouted(sessionId, cfg, userText, signal, {
    maxSteps: config?.maxSteps,
    lockKind,
    // the facade's only callers are the TUI and the CLI, and both name their
    // surface through lockKind already — so the input hook gets the same answer
    // without a second parameter to thread
    source: lockKind ?? "tui",
    retryLimit: config?.retryLimit,
    compactWarnAt: config?.compactWarnAt,
    compactCtxOnlyAt: config?.compactCtxOnlyAt,
    projectInstructions: config?.projectInstructions,
    ui,
    // pass the whole config so MCP servers merge into the registry
    config,
    // set when this turn answers a message that landed and needs a turn — a
    // backgrounded tool result (loop/steer.ts notifyTurn) or `/continue`
    ...(extra.continuationParentId !== undefined
      ? { continuationParentId: extra.continuationParentId }
      : {}),
    ...(extra.prefill ? { prefill: extra.prefill } : {}),
    // the caller's own turn id, so its broadcast subscription can recognise and
    // skip the duplicate copy of a turn it is rendering from the reply stream
    ...(extra.turnId ? { turnId: extra.turnId } : {}),
    // `@path` media mentions attach to the user message this turn appends
    ...(extra.media?.length ? { media: extra.media } : {}),
  });
}
