import { describe, expect, test } from "bun:test";
import {
  classifyProviderError,
  diagnoseProviderError,
  isTimeout,
  ProviderError,
  ProviderTimeoutError,
  resetWaitMs,
} from "../src/core/errors.ts";

describe("classifyProviderError", () => {
  test("passes ProviderError through untouched", () => {
    const pe = new ProviderError("already classified", 429, true);
    expect(classifyProviderError(pe)).toBe(pe);
  });

  // The reported bug: raw SDK text landed in the chat transcript verbatim,
  // including debugging advice aimed at whoever called fetch().
  test("strips SDK debugging tails from the transcript message", () => {
    const raw =
      "The socket connection was closed unexpectedly. For more information, pass `verbose: true` in the second argument to fetch()";
    const pe = classifyProviderError(new TypeError(raw));
    expect(pe.message).toBe("The socket connection was closed unexpectedly.");
    expect(pe.message).not.toMatch(/verbose/);
    expect(pe.message).not.toMatch(/fetch\(\)/);
  });

  test("unwraps cause so the real reason survives", () => {
    const e = new TypeError("fetch failed");
    (e as { cause?: unknown }).cause = new Error(
      "HeadersTimeoutError: Headers Timeout Error",
    );
    const pe = classifyProviderError(e);
    // previously the cause was dropped and the user saw only "fetch failed"
    expect(pe.message).toContain("fetch failed");
    expect(pe.message).toContain("Headers Timeout Error");
  });

  test("a bare TypeError never renders as an empty marker", () => {
    // regression: message "" produced a transcript line of just "✗ error "
    const pe = classifyProviderError(new TypeError());
    expect(pe.message.length).toBeGreaterThan(0);
  });

  test("collapses whitespace and caps length", () => {
    const pe = classifyProviderError(new Error("a\n\n  b\tc"));
    expect(pe.message).toBe("a b c");
    expect(
      classifyProviderError(new Error("x".repeat(900))).message.length,
    ).toBeLessThanOrEqual(500);
  });

  test("non-Error values still classify", () => {
    expect(classifyProviderError("plain string boom").message).toBe(
      "plain string boom",
    );
    expect(classifyProviderError(undefined).message).toBe(
      "unknown provider error",
    );
    expect(classifyProviderError(null).message).toBe("unknown provider error");
  });
});

describe("diagnoseProviderError — the cause and the fix", () => {
  test("names the cause and the action for the common provider failures", () => {
    const cases: [string, string][] = [
      [
        "HTTP 400: Invalid max_tokens value, the valid range is [1, 393216]",
        "output tokens",
      ],
      ["HTTP 401: Invalid API key provided", "API key"],
      ["You have exceeded your quota", "quota"],
      ["HTTP 429: Too Many Requests", "rate-limiting"],
      ["model 'gpt-9' does not exist", "does not serve this model"],
      ["Endpoint is unavailable", "down or overloaded"],
      ["fetch failed: ECONNREFUSED", "could not be reached"],
      ["content policy violation", "safety filter"],
    ];
    for (const [msg, cause] of cases) {
      const d = diagnoseProviderError(msg);
      expect(d, `no diagnosis for: ${msg}`).not.toBeNull();
      expect(d!.cause, `wrong cause for: ${msg}`).toContain(cause);
      expect(d!.fix.length).toBeGreaterThan(10); // a fix, not a platitude
    }
  });

  test("a status alone still diagnoses when the body is unhelpful", () => {
    expect(diagnoseProviderError("forbidden", 403)?.cause).toContain("refused");
    expect(diagnoseProviderError("not found", 404)?.cause).toContain(
      "path or model",
    );
    expect(diagnoseProviderError("boom", 500)?.cause).toContain("its side");
  });

  test("an unrecognized error is not given a made-up cause", () => {
    expect(diagnoseProviderError("something entirely novel")).toBeNull();
  });

  test("a gateway-side upstream cut is diagnosed, not left raw", () => {
    const d = diagnoseProviderError(
      "Streaming response failed: [upstream_interrupted] upstream stream interrupted before completion",
    );
    expect(d).not.toBeNull();
    expect(d!.cause).toContain("upstream connection");
    expect(d!.fix).toContain("retries");
  });

  test("a tool-pairing rejection is not blamed on MCP schemas", () => {
    // The bug: this message contains the word "tool", so the generic
    // tool-schema pattern claimed it and sent the reader to /mcp — where
    // nothing was wrong. It is about transcript ORDER, not tool definitions.
    const d = diagnoseProviderError(
      "Tool result is missing for tool call tool_uvCzyFQ5rXSRKIwoLWiUmy6Z.",
    );
    expect(d).not.toBeNull();
    expect(d!.cause).toContain("not next to it");
    expect(d!.fix).not.toContain("/mcp");
  });
});

describe("code bugs are not disguised as provider faults", () => {
  test("a real TypeError is reported as internal, with detail off-transcript", () => {
    let caught: unknown;
    try {
      void (undefined as unknown as { foo: { bar: number } }).foo.bar;
    } catch (e) {
      caught = e;
    }
    const pe = classifyProviderError(caught);
    // the transcript must not carry raw interpreter text
    expect(pe.message).toBe("internal error — details saved to the session");
    expect(pe.message).not.toMatch(/undefined is not an object/);
    // ...but the detail is preserved for the session log / bug reports
    expect(pe.detail).toMatch(/TypeError/);
    expect(pe.detail).toMatch(/undefined is not an object/);
    // never retry a deterministic bug
    expect(pe.retriable).toBe(false);
  });

  test("ReferenceError and SyntaxError are treated the same way", () => {
    for (const e of [
      new ReferenceError("x is not defined"),
      new SyntaxError("Unexpected token"),
    ]) {
      const pe = classifyProviderError(e);
      expect(pe.message).toBe("internal error — details saved to the session");
      expect(pe.retriable).toBe(false);
    }
  });

  test("a network-shaped TypeError is still a provider error, not internal", () => {
    // TypeError("fetch failed") is how undici reports transport death — it is
    // NOT a code bug, so it must keep its message and stay retriable
    const pe = classifyProviderError(new TypeError("fetch failed"));
    expect(pe.message).toBe("fetch failed");
    expect(pe.retriable).toBe(true);
  });

  test("an HTTP status means it came from the provider, never internal", () => {
    const e = new TypeError("weird upstream");
    (e as { status?: number }).status = 500;
    const pe = classifyProviderError(e);
    expect(pe.message).toBe("HTTP 500: weird upstream");
    expect(pe.retriable).toBe(true);
  });
});

describe("retriable classification", () => {
  // every string below was captured from a real Bun/undici failure; before the
  // fix all but the timeout ones were classified permanent and never retried
  const transport = [
    "The socket connection was closed unexpectedly.",
    "terminated",
    "Connection closed",
    "other side closed",
    "premature close",
    "The operation timed out.",
    "The operation was aborted due to timeout",
    "fetch failed",
    "read ECONNRESET",
    "connect ECONNREFUSED 127.0.0.1:443",
    "write EPIPE",
    "socket hang up",
    "getaddrinfo EAI_AGAIN api.example.com",
    "connect ETIMEDOUT",
    "connect EHOSTUNREACH",
    "connect ENETUNREACH",
    // opencode zen gateway cut the upstream connection mid-answer with no HTTP
    // status (session mvmb5q5adc4ac487, seq 4465/4467/4479)
    "Streaming response failed: [upstream_interrupted] upstream stream interrupted before completion",
  ];
  for (const msg of transport) {
    test(`retriable: ${msg.slice(0, 42)}`, () => {
      expect(classifyProviderError(new Error(msg)).retriable).toBe(true);
    });
  }

  test("429 and 5xx are retriable by status", () => {
    for (const status of [429, 500, 502, 503, 504]) {
      const e = new Error("upstream unhappy");
      (e as { status?: number }).status = status;
      expect(classifyProviderError(e).retriable).toBe(true);
    }
  });

  test("4xx client errors are NOT retriable", () => {
    for (const status of [400, 401, 403, 404, 422]) {
      const e = new Error("bad request");
      (e as { statusCode?: number }).statusCode = status;
      const pe = classifyProviderError(e);
      expect(pe.retriable).toBe(false);
      expect(pe.status).toBe(status);
    }
  });

  test("isRetryable from the SDK wins", () => {
    const e = new Error("a permanent-looking message");
    (e as { isRetryable?: boolean }).isRetryable = true;
    expect(classifyProviderError(e).retriable).toBe(true);
  });

  test("an ordinary refusal is not retriable", () => {
    expect(
      classifyProviderError(new Error("invalid model name")).retriable,
    ).toBe(false);
  });
});

describe("ProviderTimeoutError", () => {
  test("is retriable, readable, and not an AbortError", () => {
    const e = new ProviderTimeoutError(120_000);
    expect(e.retriable).toBe(true);
    expect(e.message).toBe("provider timed out after 120s with no response");
    // the turn loop keys on this: an AbortError name would end the turn as
    // "aborted" instead of retrying
    expect(e.name).not.toBe("AbortError");
    expect(isTimeout(e)).toBe(true);
  });

  test("isTimeout only matches our own timeout", () => {
    expect(isTimeout(new ProviderError("timed out", undefined, true))).toBe(
      false,
    );
    const abort = new Error("aborted");
    abort.name = "AbortError";
    expect(isTimeout(abort)).toBe(false);
  });

  test("survives classifyProviderError unchanged", () => {
    const e = new ProviderTimeoutError(3_000);
    const pe = classifyProviderError(e);
    expect(pe).toBe(e);
    expect(isTimeout(pe)).toBe(true);
  });
});

describe("status prefix", () => {
  test("an HTTP status is rendered into the message", () => {
    const e = Object.assign(new Error("预扣费额度失败"), { status: 403 });
    expect(classifyProviderError(e).message).toBe("HTTP 403: 预扣费额度失败");
  });
  test("not doubled when the message already carries it", () => {
    const e = Object.assign(new Error("429 too many requests"), {
      status: 429,
    });
    expect(classifyProviderError(e).message).toBe("429 too many requests");
  });
});

/**
 * A metered window that reopens on its own.
 *
 * The reported failure: "Failed after 3 attempts. Last error: AI_APICallError:
 * OpenCode Go usage limit reached (5-hour, resets in 2h 48m)". Two things made
 * that permanent instead of waited-out:
 *   1. the SDK marks a quota rejection non-retryable, and with no status code
 *      the classifier agreed, so the loop threw on attempt 0;
 *   2. the reset time is prose, not a `Retry-After` header, so even a retried
 *      failure would have used the ≤60s backoff — three attempts burned inside
 *      three minutes on a window that needed 168 of them.
 */
describe("a quota window with a reset time", () => {
  const live =
    "Failed after 3 attempts. Last error: AI_APICallError: OpenCode Go usage limit reached " +
    "(5-hour, resets in 2h 48m). To keep going now, an owner or admin can turn on Use balance at " +
    "https://opencode.ai/console/wrk_01M02PMKHX0Y33HNTEXKF53PWF/go (it switches back to your Go " +
    "allowance when the limit resets).";

  const sdkShaped = (msg: string, extra: Record<string, unknown> = {}) => {
    const e = new Error(msg);
    e.name = "AI_APICallError";
    return Object.assign(e, { isRetryable: false, ...extra });
  };

  test("the reset duration is read out of the message", () => {
    expect(resetWaitMs(live)).toBe(168 * 60_000); // 2h48m
    expect(resetWaitMs("resets in 45s")).toBe(45_000);
    expect(resetWaitMs("resets in 1 hour 5 minutes")).toBe(65 * 60_000);
    expect(resetWaitMs("available in 30m")).toBe(30 * 60_000);
    // no duration present: say nothing rather than guess
    expect(resetWaitMs("usage limit reached")).toBeUndefined();
    expect(resetWaitMs("resets in a while")).toBeUndefined();
  });

  test("a reset quota is retriable with that wait, even with no status code", () => {
    const pe = classifyProviderError(sdkShaped(live));
    expect(pe.retriable).toBe(true);
    expect(pe.retryAfterMs).toBe(168 * 60_000);
  });

  test("a Retry-After header wins over the prose reset time", () => {
    const pe = classifyProviderError(
      sdkShaped(live, {
        statusCode: 429,
        responseHeaders: { "retry-after": "30" },
      }),
    );
    expect(pe.retryAfterMs).toBe(30_000);
  });

  test("a HARD quota refusal stays fatal — waiting cannot fix an empty account", () => {
    // No window to reopen: the user must top up or switch profiles.
    const pe = classifyProviderError(
      sdkShaped("insufficient credit: top up your account"),
    );
    expect(pe.retriable).toBe(false);
    expect(pe.retryAfterMs).toBeUndefined();
  });

  test("an ordinary 429 with no reset time keeps the plain retry path", () => {
    const pe = classifyProviderError(
      Object.assign(new Error("429 too many requests"), { status: 429 }),
    );
    expect(pe.retriable).toBe(true);
    expect(pe.retryAfterMs).toBeUndefined(); // the loop's own backoff applies
  });
});
