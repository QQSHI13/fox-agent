export class FoxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** A tool failed; message is shown back to the model. */
export class ToolError extends FoxError {}

/** Invalid user/harness configuration. */
export class ConfigError extends FoxError {}

/** Provider/transport failure. `retriable` drives loop retry policy. */
export class ProviderError extends FoxError {
  constructor(
    message: string,
    readonly status?: number,
    readonly retriable = false,
    /**
     * Full untruncated text (and stack, for internal errors) for the session
     * log. `message` is what the transcript shows; this is what you read when
     * filing a bug. Persisted to messages.error.
     */
    readonly detail?: string,
    /**
     * How long the provider asked us to wait, in ms (a `Retry-After` header).
     * Absent when the response carried none — the caller then uses its own
     * backoff. A rate-limited gateway that says "wait 60s" should be believed.
     */
    readonly retryAfterMs?: number,
  ) {
    super(message);
  }
}

/**
 * A timeout we raised ourselves because the provider went quiet. Distinct from
 * an AbortError: the user did not interrupt anything, so the turn must retry
 * rather than end as "aborted".
 */
export class ProviderTimeoutError extends ProviderError {
  constructor(idleMs: number) {
    super(
      `provider timed out after ${Math.round(idleMs / 1000)}s with no response`,
      undefined,
      true,
    );
  }
}

export const isTimeout = (e: unknown): e is ProviderTimeoutError =>
  e instanceof ProviderTimeoutError;

/**
 * A stream that ENDED without ever delivering a finish reason.
 *
 * The AI SDK's `fullStream` enqueues a `finish` part when the response
 * completes. No `finish` part therefore means the connection was cut
 * mid-answer — and reporting that as `reason: "stop"` claimed a clean success
 * on a truncated reply, so the turn never retried it. `truncated` marks it so
 * the turn loop may retry even after text has streamed: half an answer from a
 * dropped socket is worth replacing, not keeping.
 */
export class TruncatedStreamError extends ProviderError {
  readonly truncated = true;
  /**
   * `cause` is the failure the transport raised AFTER the response had started
   * (a reset socket, a gateway closing the body). The "no finish reason" case
   * has none — the stream simply ended. Keeping the cause in the message is
   * what makes the retry/resume line actionable instead of generic.
   */
  constructor(model: string, cause?: ProviderError) {
    super(
      cause
        ? `the stream was cut off mid-answer (${model}): ${cause.message}`
        : `the stream ended with no finish reason (${model}) — the connection dropped mid-answer`,
      cause?.status,
      true,
      cause?.detail,
      cause?.retryAfterMs,
    );
  }
}

export const isTruncated = (e: unknown): e is TruncatedStreamError =>
  e instanceof TruncatedStreamError;

/**
 * Classify a failure raised after the stream had already started.
 *
 * A connection that drops mid-answer is the one failure the turn MUST act on
 * rather than report: output has streamed, so the answer is half-written and
 * the user is looking at it. `TruncatedStreamError` is the marker for "this
 * ended early, and the loop may continue from where it stopped". Only
 * retriable failures qualify — a 400/401 mid-stream is a real refusal, and
 * replaying it would only repeat the same error.
 *
 * `started` is false when the failure arrived before any part did: nothing was
 * shown, so the ordinary classification (and an ordinary retry from zero) is
 * the correct handling.
 */
export function streamFailure(
  model: string,
  e: unknown,
  started: boolean,
): ProviderError {
  const pe = classifyProviderError(e);
  // already wrapped (an `error` part thrown inside the loop, or the no-finish
  // check): wrapping again would nest the message once per layer
  if (pe instanceof TruncatedStreamError || !started || !pe.retriable)
    return pe;
  return new TruncatedStreamError(model, pe);
}

/** Read a `Retry-After` header (seconds or an HTTP date) into ms, if present. */
export function retryAfterMs(headers: unknown): number | undefined {
  const h = headers as
    { get?: (k: string) => string | null } | Record<string, string> | undefined;
  if (!h) return undefined;
  const raw =
    typeof (h as { get?: unknown }).get === "function"
      ? (h as { get: (k: string) => string | null }).get("retry-after")
      : (h as Record<string, string>)["retry-after"];
  if (!raw) return undefined;
  const secs = Number(raw);
  if (Number.isFinite(secs) && secs >= 0) return Math.round(secs * 1000);
  // an HTTP-date form
  const at = Date.parse(raw);
  return Number.isFinite(at) ? Math.max(0, at - Date.now()) : undefined;
}

/** `2h 48m`, `1 hour 5 minutes`, `90s`, `3d 4h` → milliseconds. */
function parseDuration(s: string): number | undefined {
  let total = 0;
  let found = false;
  for (const m of s.matchAll(
    /(\d+(?:\.\d+)?)\s*(days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/gi,
  )) {
    const unit = m[2].toLowerCase();
    const mult = unit.startsWith("d")
      ? 86_400_000
      : unit.startsWith("h")
        ? 3_600_000
        : unit.startsWith("m")
          ? 60_000
          : 1_000;
    total += Number(m[1]) * mult;
    found = true;
  }
  return found && total > 0 ? Math.round(total) : undefined;
}

/**
 * How long a provider said to wait, read out of the message body.
 *
 * Endpoints that meter a rolling window ("Go usage limit reached, 5-hour,
 * resets in 2h 48m") usually send NO `Retry-After` header — the reset time is
 * prose in the error. Without reading it the loop fell back to its own ≤60s
 * backoff, spent every attempt inside three minutes, and reported a permanent
 * failure for a condition that repairs itself. This is the number that turns a
 * long quota wait into a real wait.
 */
export function resetWaitMs(text: string): number | undefined {
  const m =
    /\bresets?\s+in\s+([^).;]+)/i.exec(text) ??
    /\b(?:available|retry)\s+(?:again\s+)?in\s+([^).;]+)/i.exec(text);
  return m ? parseDuration(m[1]) : undefined;
}

/**
 * A provider that is DONE with this request for a while: a metered window or
 * quota that reopens on its own. Distinct from a hard refusal (bad key, no
 * credit at all), which waiting cannot fix.
 */
const QUOTA_WINDOW =
  /usage limit|rate.?limit|too many requests|quota|allowance|credits? (?:exhausted|used)|budget exceeded/i;

const RETRIABLE_PATTERNS = [
  /429/,
  /rate.?limit/i,
  /too many requests/i,
  /overloaded/i,
  /timeout/i,
  /timed out/i,
  /econnreset/i,
  /econnrefused/i,
  /epipe/i,
  /socket hang ?up/i,
  /fetch failed/i,
  /network/i,
  /\b50[234]\b/,
  // transport failures Bun/undici actually produce. Without these the most
  // common mid-stream disconnects were classified permanent and never retried.
  /socket connection was closed/i,
  /connection closed/i,
  /stream (was )?closed/i,
  // gateway-side cut: opencode's zen endpoint reports "Streaming response
  // failed: [upstream_interrupted] upstream stream interrupted before
  // completion" with no HTTP status, so without these it classified as a
  // permanent refusal and the turn died on attempt 0 (seen at seq 4465/4467
  // in session mvmb5q5adc4ac487). Transient by nature: retry / resume.
  /upstream[\s_-]?interrupt/i,
  /stream (was )?interrupt/i,
  /other side closed/i,
  /premature close/i,
  /^terminated$/i,
  /etimedout/i,
  /ehostunreach/i,
  /enetunreach/i,
  /eai_again/i,
];

/** Programmer errors — a bug in fox-agent, not a provider fault. */
const INTERNAL_NAMES = new Set([
  "TypeError",
  "ReferenceError",
  "SyntaxError",
  "RangeError",
]);

/** SDK debugging tails that are noise in a chat transcript. */
const NOISE = [
  // note: does not consume the preceding "." — that period terminates the real
  // message and dropping it leaves a sentence with no end
  /\s*For more information,? pass `?verbose: true`?[^.]*\.?/gi,
  /\s*\(see https?:\/\/\S+\)/gi,
];

const clean = (s: string): string => {
  let out = s.replace(/\s+/g, " ");
  for (const re of NOISE) out = out.replace(re, "");
  return out.trim();
};

/** Fold a nested `cause` chain into one line; undici hides the real reason there. */
function withCause(e: unknown, msg: string): string {
  const seen = new Set<unknown>([e]);
  let cur = (e as { cause?: unknown })?.cause;
  const parts: string[] = [];
  while (cur && !seen.has(cur) && parts.length < 3) {
    seen.add(cur);
    const cm = clean(String((cur as Error)?.message ?? cur ?? ""));
    if (cm && cm !== msg && !parts.includes(cm) && !msg.includes(cm))
      parts.push(cm);
    cur = (cur as { cause?: unknown })?.cause;
  }
  return parts.length ? `${msg}: ${parts.join(": ")}` : msg;
}

export function classifyProviderError(e: unknown): ProviderError {
  if (e instanceof ProviderError) return e;
  const src = e as
    | {
        statusCode?: number;
        status?: number;
        isRetryable?: boolean;
        message?: string;
        name?: string;
        stack?: string;
        responseHeaders?: unknown;
      }
    | undefined;
  const status =
    typeof src?.statusCode === "number"
      ? src.statusCode
      : typeof src?.status === "number"
        ? src.status
        : undefined;
  const name = typeof src?.name === "string" ? src.name : "";

  const rawMsg = String(src?.message ?? e ?? "");
  const base = clean(rawMsg).slice(0, 500);
  const msg = withCause(e, base).slice(0, 500);

  // A TypeError with no HTTP status and nothing network-shaped is our bug.
  // Reporting it as a provider error hides real defects, so say so plainly and
  // keep the raw text + stack in `detail` for the session log.
  // Only the MESSAGE is checked for network patterns — the stack trace of a
  // TypeError will naturally contain frames from network code (fetch, streams,
  // SDK internals) even when the error itself is a null-reference bug. Checking
  // the stack let "null is not an object (evaluating 'j.window')" slip through
  // as "retriable" because the SDK's stack happened to mention "socket".
  const networkish = RETRIABLE_PATTERNS.some((p) => p.test(msg));
  if (INTERNAL_NAMES.has(name) && status === undefined && !networkish) {
    const detail = [`${name}: ${rawMsg}`, src?.stack ?? ""]
      .filter(Boolean)
      .join("\n");
    return new ProviderError(
      "internal error — details saved to the session",
      undefined,
      false,
      detail,
    );
  }

  // never render an empty marker: fall back to the error's own name
  let finalMsg = msg || name || "unknown provider error";
  // The HTTP status is the first thing a provider error needs to say — a bare
  // "预扣费额度失败" or "Unauthorized" hides whether it's auth, quota, or rate
  // limiting. Prefix it unless the message already carries it. Only FAILURE
  // statuses: SDKs also attach `statusCode: 200` to "failed to process the
  // successful response" (a body that died mid-stream), and "HTTP 200: …"
  // reads as a contradiction.
  if (
    typeof status === "number" &&
    status >= 400 &&
    !new RegExp(`\\b${status}\\b`).test(finalMsg)
  ) {
    finalMsg = `HTTP ${status}: ${finalMsg}`;
  }
  const retriable =
    src?.isRetryable === true ||
    (typeof status === "number" ? status === 429 || status >= 500 : networkish);
  // A metered window that reopens on its own is retriable even when the SDK
  // marks it non-retryable (the AI SDK sets `isRetryable: false` on a 403-shaped
  // quota rejection), and its reset time is usually prose rather than a
  // `Retry-After` header. Reading both is what lets the loop wait it out instead
  // of burning three attempts in three minutes and reporting a dead end.
  const quotaWait = QUOTA_WINDOW.test(finalMsg)
    ? (resetWaitMs(finalMsg) ?? resetWaitMs(rawMsg))
    : undefined;
  return new ProviderError(
    finalMsg,
    status,
    retriable || quotaWait !== undefined,
    rawMsg.length > finalMsg.length ? clean(rawMsg) : undefined,
    // a gateway that says "wait 60s" should be believed over our own backoff
    retryAfterMs(src?.responseHeaders) ?? quotaWait,
  );
}

/**
 * A provider error, explained: what most likely went wrong and what to do.
 *
 * A raw upstream string ("Upstream request failed: [invalid_request_error]
 * Invalid max_tokens value…") is technically complete and practically useless —
 * it names a field, not a cause or a fix. These are the common shapes, mapped to
 * the thing the user can actually change.
 */
const DIAGNOSES: { test: RegExp; cause: string; fix: string }[] = [
  {
    test: /max_tokens|max_output_tokens|maximum context|too long|context length/i,
    cause: "the request asked for more output tokens than this endpoint allows",
    fix: "lower sampling.maxOutputTokens in your config, or let the provider pick its own default",
  },
  {
    test: /invalid api key|unauthorized|401|authentication|api key not valid|incorrect api key/i,
    cause: "the API key was rejected",
    fix: "check the key for this profile (/login re-runs the setup wizard, /model switches profiles)",
  },
  {
    test: /insufficient|quota|credit|billing|payment|余额|额度/i,
    cause: "the account is out of quota or credit",
    fix: "top up the account, or switch to another profile with /model",
  },
  {
    test: /rate.?limit|429|too many requests/i,
    cause: "the endpoint is rate-limiting this key",
    fix: "wait, or use another profile; the turn is retried automatically a few times",
  },
  {
    test: /model.*not found|unknown model|does not exist|no such model/i,
    cause: "the endpoint does not serve this model id",
    fix: "pick a model the endpoint lists (/model, or /models to see the list)",
  },
  {
    test: /endpoint is unavailable|service unavailable|overloaded|502|503|504/i,
    cause: "the provider is down or overloaded",
    fix: "retry, or switch profile with /model",
  },
  {
    test: /fetch failed|ENOTFOUND|ECONNREFUSED|network|socket|dns/i,
    cause: "the endpoint could not be reached",
    fix: "check the base URL and the network (a proxy or VPN may be needed)",
  },
  {
    test: /timed? ?out|timeout/i,
    cause: "the provider went quiet before answering",
    fix: "raise request-timeout-ms, or use a faster model",
  },
  // The body cap, not the context window. Base64 JSON is 4/3 of the raw file,
  // so a session that accumulates screenshots overruns an endpoint's request
  // limit while its TOKEN budget still reads comfortable — the two are
  // different units and only one of them was being measured. Naming the fix
  // matters because "reduce the length of the messages" invites deleting the
  // wrong thing: the text is not what is heavy, the attachments are.
  {
    test: /413|request (body|entity) too large|body.{0,20}too large|payload too large|content.length exceeded/i,
    cause:
      "the request body is over the endpoint's size cap — almost always accumulated image attachments, since every one rides as base64 (4/3 of its file size)",
    fix: "`ctx delete` the image-heavy tool results, or set mediaWebp=false on an endpoint that does not accept WebP; the attachments stay in the session either way",
  },
  {
    test: /stream.*(closed|ended)|connection closed|premature/i,
    cause: "the provider closed the stream mid-answer",
    fix: "usually transient — the turn is retried; if it repeats, try another profile",
  },
  {
    test: /upstream[\s_-]?interrupt|stream (was )?interrupt/i,
    cause:
      "the gateway's upstream connection dropped before the answer finished",
    fix: "usually transient — the turn retries (or resumes a partial answer) automatically; if it repeats, switch profile or model with /model",
  },
  {
    test: /content.?filter|content.?policy|content_policy|safety|refusal/i,
    cause: "the request was refused by the provider's safety filter",
    fix: "rephrase, or use a model without that filter",
  },
  // BEFORE the generic tool-schema pattern below, which also matches the word
  // "tool" — this shape is about transcript PAIRING, not tool definitions, and
  // sending the reader to /mcp for it is actively misleading. It happens when a
  // call and its result end up apart on the wire (an aborted step whose
  // detached tool finishes later); the request is rejected until they are
  // repaired, so the fix names the two moves that actually work.
  {
    test: /tool result is missing|missing tool (result|call)|tool_call_id.*(not found|missing)/i,
    cause: "the transcript has a tool call whose result is not next to it",
    fix: "the harness drops the unpaired half on the next request; if it repeats, /undo the last ctx op or switch profile with /model",
  },
  {
    test: /tool|function.*(invalid|schema)|json.*invalid/i,
    cause: "the provider rejected the tool definitions",
    fix: "an MCP server may be sending a malformed schema; check /mcp",
  },
];

/**
 * Explain a provider error: the status, the likely cause, and the fix.
 * Returns null when nothing matches — the raw message is then the best we have.
 */
export function diagnoseProviderError(
  message: string,
  status?: number,
): { cause: string; fix: string } | null {
  for (const d of DIAGNOSES) {
    if (d.test.test(message)) return { cause: d.cause, fix: d.fix };
  }
  if (status === 401 || status === 403)
    return {
      cause: "the endpoint refused the request (auth or permission)",
      fix: "check the key and the profile's permissions (/login, /model)",
    };
  if (status === 404)
    return {
      cause: "the endpoint does not have that path or model",
      fix: "check the base URL and the model id (/model)",
    };
  if (status !== undefined && status >= 500)
    return {
      cause: "the provider is failing on its side",
      fix: "retry, or switch profile with /model",
    };
  return null;
}

export function errMsg(e: unknown): string {
  return (e instanceof Error ? e.message : String(e)).slice(0, 500);
}
