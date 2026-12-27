/**
 * Model registry: context windows / output caps / capabilities. Lookup order:
 * user config → the active endpoint's own /models listing → the cached
 * models.dev catalog → conservative defaults. No hardcoded model table, no
 * hardcoded costs: the catalog is the single source (it knows models this
 * code has never heard of), and cost tallying is a bundled plugin's job
 * (plugins/cost), priced from the same catalog at render time.
 */
import { lookupCatalogModel, type CatalogModel } from "./modelsdev.ts";
import { endpointModels } from "./endpointmodels.ts";

export interface ModelInfo {
  contextWindow: number;
  maxOutput: number;
  vision?: boolean;
  /** accepts audio input (mp3/wav/...) */
  audio?: boolean;
  /** accepts video input (mp4/webm/...) */
  video?: boolean;
  /** accepts document input (pdf) — a distinct modality from `image` */
  pdf?: boolean;
  reasoning?: boolean;
}

const UNKNOWN: ModelInfo = { contextWindow: 131_072, maxOutput: 16_384 };

/**
 * Model entries from `[providers.*.models]` config tables, registered by
 * `loadConfig`. Module-level for the same reason as `setCustomProviders` —
 * `lookupModel` is called from budget checks deep in the render path, where
 * threading a config through would change a dozen signatures.
 */
let configured: {
  id: string;
  contextWindow?: number;
  maxOutput?: number;
  reasoning?: boolean;
  input?: string[];
}[] = [];

export function setConfiguredModels(models: typeof configured): void {
  configured = models;
}

/**
 * The base URL the active provider points at, set on config load and on
 * /model//login switches. The endpoint's own /models listing outranks the
 * catalog for THIS endpoint: the catalog lags real upgrades (it still says
 * 262k for kimi-for-coding, which the endpoint now serves as a 1M-context
 * model). Module-level for the same reason as `configured` — lookupModel is
 * called from render paths with just an id.
 */
let activeEndpoint: string | null = null;
export function setActiveEndpoint(baseUrl: string | null | undefined): void {
  activeEndpoint = baseUrl ? baseUrl.replace(/\/$/, "") : null;
}

/**
 * One input-modality token as a canonical kind. Endpoints report modalities in
 * two dialects — plain kinds (`"image"`, what models.dev and most gateways
 * emit) and MIME types (`"image/png"`, what kimi/mimo/opencode listings emit).
 * A raw `includes("image")` misses every MIME-typed record, which is how a
 * vision-capable model read as text-only and refused image attachments.
 */
export function modalityOf(
  token: string,
): "image" | "audio" | "video" | "pdf" | undefined {
  const t = token.toLowerCase();
  if (t.startsWith("image")) return "image";
  if (t.startsWith("audio")) return "audio";
  if (t.startsWith("video")) return "video";
  if (t.startsWith("application/pdf") || t === "pdf") return "pdf";
  return undefined;
}

/** Does an input list (either dialect) declare this kind of media? */
function hasModality(inputs: string[] | undefined, kind: string): boolean {
  return !!inputs?.some((t) => modalityOf(t) === kind);
}

/** A catalog-shaped record -> the capability half of ModelInfo. */
function mediaFlags(inputs: string[] | undefined): Partial<ModelInfo> {
  return {
    vision: hasModality(inputs, "image"),
    audio: hasModality(inputs, "audio"),
    video: hasModality(inputs, "video"),
    pdf: hasModality(inputs, "pdf"),
  };
}

export function lookupModel(id: string): ModelInfo {
  // The user's own config wins first: it is the only source that can describe a
  // model no endpoint and no catalog knows about.
  const c = configured.find((m) => m.id === id);
  if (c) {
    return {
      contextWindow: c.contextWindow ?? UNKNOWN.contextWindow,
      maxOutput: c.maxOutput ?? UNKNOWN.maxOutput,
      ...mediaFlags(c.input),
      reasoning: c.reasoning,
    };
  }
  // The active endpoint's own /models listing outranks the catalog: endpoints
  // know what they serve TODAY (model swaps, gated variants), the catalog
  // lags. A field the endpoint does not report falls through to the catalog
  // below — an endpoint that declares modalities but no context window still
  // knows something the catalog may not.
  // Case-insensitive like the catalog merge below: endpoints list `MiniMax-M3`
  // while a config or session row may say `minimax-m3`, and an exact-string
  // match silently fell through to the 131k default.
  const ep = activeEndpoint
    ? (() => {
        const list = endpointModels(activeEndpoint);
        return (
          list?.find((m) => m.id === id) ??
          list?.find((m) => m.id.toLowerCase() === id.toLowerCase())
        );
      })()
    : undefined;
  // Exact figures from the models.dev catalog — the single source for model
  // facts. Nothing hardcodes a model here.
  const cat = lookupCatalogModel(id);
  const context = ep?.context ?? cat?.context;
  if (!context && !ep?.inputs && !cat?.context) {
    // Unknown to every source: conservative defaults so budget checks stay safe.
    return UNKNOWN;
  }
  return {
    contextWindow: context ?? UNKNOWN.contextWindow,
    maxOutput: ep?.output ?? cat?.output ?? UNKNOWN.maxOutput,
    ...mediaFlags(ep?.inputs ?? cat?.inputs),
    reasoning: ep?.reasoning ?? cat?.reasoning,
  };
}

/**
 * Token estimate — CJK-aware, matching kimi-code's heuristic: ASCII ≈ chars/4,
 * every non-ASCII char (CJK, emoji) counts as 1 token. A flat chars/4 badly
 * under-reads CJK-dense history (where most chars are 1 token each), so the
 * max(report, estimate) guard would under-fire. Real usage still comes from
 * API responses; this only covers what the report misses.
 */
export function estimateTokens(s: string): number {
  if (!s) return 0;
  let ascii = 0;
  let nonAscii = 0;
  for (const ch of s) {
    if (ch.codePointAt(0)! <= 127) ascii++;
    else nonAscii++;
  }
  return Math.ceil(ascii / 4) + nonAscii;
}
