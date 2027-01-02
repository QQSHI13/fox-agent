/**
 * The gateway's Settings surface: one validated catalog of the config a person
 * can actually change from the UI, and a patch parser that maps it back onto
 * top-level config keys the daemon controller already knows how to save.
 *
 * Every field is derived from the live Config — nothing here invents a second
 * source of truth. Edits go through `DaemonConfigController.set`, so a web
 * change and a TUI `/settings` write end up in the same global file with the
 * same validation.
 */
import { resolveChatCwd, SETTINGS, type Config, type SettingSpec } from "../core/config.ts";
import { isReasoningEffort, REASONING_EFFORTS } from "../core/reasoning.ts";

export interface SettingOption {
  value: string;
  label: string;
}

export interface SettingField {
  key: string;
  label: string;
  description: string;
  kind: "text" | "number" | "select" | "toggle" | "secret";
  value: string | number | boolean;
  default?: string;
  placeholder?: string;
  options?: SettingOption[];
  secretSet?: boolean;
  /** Needs a gateway restart (or daemon restart) before it takes effect. */
  restart?: boolean;
}

export interface SettingSection {
  id: string;
  label: string;
  fields: SettingField[];
}

export interface SettingsSnapshot {
  path: string;
  sections: SettingSection[];
}

/** The `/settings` knobs worth showing in a web panel: behaviours a person
 *  picks on purpose. TUI-only knobs (frame interval, scrollbar) stay in the
 *  terminal. */
const ADVANCED_KEYS = [
  "maxSteps",
  "retryLimit",
  "compactWarnAt",
  "compactCtxOnlyAt",
  "requestTimeoutMs",
  "toolOutputCap",
  "readCap",
  "searchLimit",
  "searchHidden",
  "mediaWebp",
  "diagnostics",
  "contextMarkers",
];

function specDefault(spec: SettingSpec): string | number | boolean {
  return spec.validate(spec.def);
}

function specKind(spec: SettingSpec): "toggle" | "number" | "text" {
  const d = specDefault(spec);
  if (typeof d === "boolean") return "toggle";
  if (typeof d === "number") return "number";
  return "text";
}

function specField(spec: SettingSpec, cfg: Config): SettingField {
  const raw = (cfg as unknown as Record<string, unknown>)[spec.key];
  const kind = specKind(spec);
  const value =
    kind === "toggle"
      ? typeof raw === "boolean"
        ? raw
        : (specDefault(spec) as boolean)
      : kind === "number"
        ? typeof raw === "number"
          ? raw
          : (specDefault(spec) as number)
        : raw === undefined
          ? ""
          : String(raw);
  return {
    key: spec.key,
    label: spec.key,
    description: spec.desc,
    kind,
    value,
    default: spec.def,
  };
}

export function settingsSnapshot(cfg: Config, path: string): SettingsSnapshot {
  const g = cfg.gateway ?? {};
  const profiles = Object.keys(cfg.providers ?? {});
  const advanced = ADVANCED_KEYS.map((k) => SETTINGS.find((s) => s.key === k)).filter(
    (s): s is SettingSpec => !!s,
  );
  return {
    path,
    sections: [
      {
        id: "model",
        label: "Model",
        fields: [
          {
            key: "model",
            label: "Model",
            description: "Default model for new chats",
            kind: "text",
            value: cfg.model,
          },
          {
            key: "provider",
            label: "Provider",
            description: profiles.length
              ? `A profile from ${profiles.join(", ")}, or an API format`
              : "Provider profile name or API format (openai-compatible, anthropic, google)",
            kind: "text",
            value: cfg.provider,
            placeholder: "openai-compatible",
          },
          {
            key: "baseUrl",
            label: "Base URL",
            description: "API endpoint the provider speaks to",
            kind: "text",
            value: cfg.baseUrl,
          },
          {
            key: "apiKey",
            label: "API key",
            description: "Stored in the global config file — type a new value to replace it",
            kind: "secret",
            value: "",
            secretSet: !!cfg.apiKey,
            placeholder: cfg.apiKey ? "configured — type to replace" : "not set",
          },
          {
            key: "reasoningEffort",
            label: "Reasoning effort",
            description: "Default effort for models that support it",
            kind: "select",
            value: cfg.reasoningEffort ?? "",
            options: [
              { value: "", label: "Default" },
              ...REASONING_EFFORTS.map((e) => ({ value: String(e), label: String(e) })),
            ],
          },
        ],
      },
      {
        id: "chat",
        label: "Chat",
        fields: [
          {
            key: "chatCwd",
            label: "Chat directory",
            description:
              "Working directory every chat session is rooted in. Chat sessions are not tied to a project.",
            kind: "text",
            value: cfg.chatCwd ?? "",
            placeholder: resolveChatCwd(cfg),
          },
        ],
      },
      {
        id: "gateway",
        label: "Gateway",
        fields: [
          {
            key: "gateway.port",
            label: "Port",
            description: "0 picks a free port. Applies the next time the gateway starts.",
            kind: "number",
            value: g.port ?? 8787,
            restart: true,
          },
          {
            key: "gateway.autoStart",
            label: "Start with the daemon",
            description: "Start the web gateway when the background daemon boots",
            kind: "toggle",
            value: g.autoStart === true,
          },
        ],
      },
      {
        id: "advanced",
        label: "Advanced",
        fields: advanced.map((spec) => specField(spec, cfg)),
      },
    ],
  };
}

export interface SettingsPatch {
  values: Record<string, unknown>;
  deleteKeys: string[];
}

/** Validate an incoming `{ key: value }` patch against the live config.
 *  Throws with a readable message on anything the file would reject. */
export function parseSettingsPatch(
  cfg: Config,
  patch: Record<string, unknown>,
): SettingsPatch {
  const values: Record<string, unknown> = {};
  const deleteKeys: string[] = [];
  const gatewayPatch: Record<string, unknown> = {};
  let gatewayTouched = false;

  for (const [key, raw] of Object.entries(patch)) {
    if (key === "model" || key === "provider" || key === "baseUrl" || key === "apiKey") {
      const s = typeof raw === "string" ? raw.trim() : "";
      // An empty api key field means "leave it alone": the UI never renders
      // the stored secret, so a blank box is not a request to clear it.
      if (key === "apiKey" && !s) continue;
      if (!s) throw new Error(`${key} cannot be empty`);
      if (key === "baseUrl" && !/^https?:\/\/\S+$/i.test(s))
        throw new Error("baseUrl must be an http(s) URL");
      values[key] = s;
      continue;
    }
    if (key === "reasoningEffort") {
      const s = typeof raw === "string" ? raw.trim() : "";
      if (!s) {
        deleteKeys.push("reasoningEffort");
        continue;
      }
      if (!isReasoningEffort(s)) throw new Error(`unknown reasoning effort '${s}'`);
      values.reasoningEffort = s;
      continue;
    }
    if (key === "chatCwd") {
      const s = typeof raw === "string" ? raw.trim() : "";
      // Empty means "use the default" — clear the key rather than writing "".
      if (!s) {
        deleteKeys.push("chatCwd");
        continue;
      }
      values.chatCwd = s;
      continue;
    }
    if (key === "gateway.port") {
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 0 || n > 65535)
        throw new Error("port must be a whole number between 0 and 65535");
      gatewayPatch.port = n;
      gatewayTouched = true;
      continue;
    }
    if (key === "gateway.autoStart") {
      if (typeof raw !== "boolean") throw new Error("autoStart must be true or false");
      gatewayPatch.autoStart = raw;
      gatewayTouched = true;
      continue;
    }
    const spec = SETTINGS.find((s) => s.key === key);
    if (!spec) throw new Error(`unknown setting '${key}'`);
    const s = typeof raw === "string" ? raw.trim() : String(raw);
    if (!s) {
      deleteKeys.push(key);
      continue;
    }
    try {
      values[key] = spec.validate(s);
    } catch (e) {
      throw new Error(`${key}: ${(e as Error).message}`, { cause: e });
    }
  }

  if (gatewayTouched) values.gateway = { ...(cfg.gateway ?? {}), ...gatewayPatch };
  return { values, deleteKeys };
}
