// Native Anthropic provider with prompt caching. Cache breakpoints sit on
// the system prompt and the tail of the message list so long sessions stop
// re-paying for the stable prefix.
import { streamText, jsonSchema, type ToolSet } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import type {
  ChatMessage,
  ProviderConfig,
  StreamEvent,
  ToolDef,
} from "./types.ts";
import { streamFailure, TruncatedStreamError } from "../core/errors.ts";
import { startWatchdog } from "./watchdog.ts";
import {
  reasoningProviderOptions,
  samplingOptions,
  outputTokenOptions,
  streamErrorSink,
} from "./index.ts";
import { toModelMessages } from "./convert.ts";

const CACHE_OFF = process.env.FOX_AGENT_ANTHROPIC_CACHE === "0";

export async function* streamChat(
  cfg: ProviderConfig,
  messages: ChatMessage[],
  tools: ToolDef[],
  signal?: AbortSignal,
): AsyncGenerator<StreamEvent> {
  const provider = createAnthropic({
    baseURL: cfg.baseUrl || undefined,
    apiKey: cfg.apiKey,
    ...(cfg.headers && Object.keys(cfg.headers).length
      ? { headers: cfg.headers }
      : {}),
  });
  const model = provider.languageModel(cfg.model);

  const toolSet: ToolSet = {};
  for (const t of tools)
    toolSet[t.name] = {
      description: t.description,
      inputSchema: jsonSchema(t.parameters as never),
    };

  const wd = startWatchdog(cfg.requestTimeoutMs, signal);
  // true once any part has arrived: a later failure cut off a streamed answer,
  // which is resumable rather than a fresh request that just failed
  let sawPart = false;
  try {
    const sysText = messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n");
    const rest = toModelMessages(messages.filter((m) => m.role !== "system"));
    if (!rest.length) rest.push({ role: "user", content: "(begin)" });

    // cache breakpoints: system + the last two messages. The final one is the
    // ephemeral runtime tail, rebuilt every step, so the entry that actually
    // gets reused is the one below it — the last stable history message.
    // Everything up to there stays a cached prefix.
    if (!CACHE_OFF && sysText) {
      (
        rest[rest.length - 1] as { providerOptions?: Record<string, unknown> }
      ).providerOptions = {
        anthropic: { cacheControl: { type: "ephemeral" } },
      };
      if (rest.length > 1) {
        (
          rest[rest.length - 2] as { providerOptions?: Record<string, unknown> }
        ).providerOptions = {
          anthropic: { cacheControl: { type: "ephemeral" } },
        };
      }
    }

    const result = streamText({
      model,
      ...(sysText ? { system: sysText } : {}),
      messages: rest,
      ...(tools.length ? { tools: toolSet } : {}),
      // the SDK clamps a model it does not recognize to 4096 output tokens and
      // logs a warning; we know the real ceiling, so pass it (an explicit
      // sampling override still wins, being spread after)
      ...outputTokenOptions(cfg),
      ...samplingOptions(cfg.sampling),
      ...reasoningProviderOptions(cfg),
      // the SDK's default onError is `console.error(error)`, which prints the
      // response body and the prompt to stderr — see streamErrorSink
      onError: streamErrorSink(cfg),
      abortSignal: wd.signal,
    });

    let finish = "";
    for await (const part of result.fullStream) {
      wd.progress(); // any part counts as progress: rearm the idle clock
      if (part.type !== "error") sawPart = true;
      switch (part.type) {
        case "text-delta":
          if (part.text) yield { type: "text", delta: part.text };
          break;
        case "reasoning-delta":
          if (part.text) yield { type: "reasoning", delta: part.text };
          break;
        case "tool-call":
          yield {
            type: "tool_call",
            call: {
              id: part.toolCallId,
              name: part.toolName,
              arguments:
                typeof part.input === "string"
                  ? part.input
                  : JSON.stringify(part.input ?? {}),
            },
          };
          break;
        case "error":
          throw streamFailure(cfg.model, part.error, sawPart);
        case "finish":
          finish = part.finishReason;
          if (part.totalUsage)
            yield {
              type: "usage",
              prompt_tokens: part.totalUsage.inputTokens ?? 0,
              completion_tokens: part.totalUsage.outputTokens ?? 0,
              // input re-sent from the prefix cache: the part of the bill that
              // stops getting charged once a prompt has been seen before
              cached_tokens:
                part.totalUsage.inputTokenDetails?.cacheReadTokens ?? 0,
            };
          break;
      }
    }
    // An aborted stream does NOT throw — `fullStream` simply ends. Without
    // these checks a timeout would look like a clean "stop" and the turn would
    // report success on a provider that never answered.
    if (wd.timedOut) throw wd.error();
    if (signal?.aborted) {
      const err = new Error("aborted");
      err.name = "AbortError";
      throw err;
    }
    // No finish part = the connection was cut mid-answer. Reporting that as
    // "stop" claimed a clean success on a truncated reply, so the turn never
    // retried it. Throw instead: the turn loop retries it.
    if (!finish) throw new TruncatedStreamError(cfg.model);
    yield { type: "done", reason: finish };
  } catch (e) {
    // ORDER MATTERS: the watchdog aborts via the same combined signal, so
    // `signal.aborted` is true for an idle timeout too. Checking abort first
    // would report every timeout as a user interrupt and skip the retry.
    if (wd.timedOut) throw wd.error();
    if (signal?.aborted) {
      const err = new Error("aborted");
      err.name = "AbortError";
      throw err;
    }
    throw streamFailure(cfg.model, e, sawPart);
  } finally {
    wd.done();
  }
}
