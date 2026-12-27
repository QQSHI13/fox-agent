// ChatMessage[] -> AI SDK ModelMessage[] conversion shared by all providers.
import type { ModelMessage, AssistantContent, ToolResultPart } from "ai";
import type { ChatMessage, MediaPart } from "./types.ts";

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s || "{}");
  } catch {
    return {};
  }
}

/**
 * How a provider consumes media attached to tool results.
 *
 * - "native": the SDK maps tool-result content file parts to real media
 *   blocks (anthropic: base64 image blocks; google: inlineData in the
 *   functionResponse). Media stays in the tool message.
 * - "user-fallback": the SDK STRINGIFIES tool-result content
 *   (`JSON.stringify(output.value)` — verified in @ai-sdk/openai-compatible
 *   and @ai-sdk/openai chat mappers), so the model receives the base64 blob
 *   as literal text and understands nothing. Media must move to the one
 *   multipart-safe role: a synthetic user message right after the tool
 *   result, carrying real file parts the SDK maps to `image_url` /
 *   `input_audio` / `video_url`.
 */
export type MediaRouting = "native" | "user-fallback";

/** Ref-only parts (a blob the hydration step could not resolve) carry no
 *  bytes and would build a broken file part — drop them instead. */
function withData(media: MediaPart[] | undefined): MediaPart[] {
  return media?.filter((p) => p.data !== undefined) ?? [];
}

/** The file-part shape the tool-result content union expects (narrower
 *  than the SDK's broad FilePart — `data` must be the tagged data form). */
function mediaFilePart(p: MediaPart) {
  return {
    type: "file" as const,
    data: { type: "data" as const, data: p.data ?? "" },
    mediaType: p.mimeType,
    ...(p.filename ? { filename: p.filename } : {}),
  };
}

/** The tool message keeps its text; media moves out when routing demands. */
function toolOutput(
  m: ChatMessage,
  routing: MediaRouting,
): ToolResultPart["output"] {
  const media = routing === "user-fallback" ? [] : withData(m.media);
  return media.length
    ? {
        type: "content",
        value: [
          { type: "text", text: m.content },
          ...media.map((p) => mediaFilePart(p)),
        ],
      }
    : { type: "text", value: m.content };
}

/**
 * MediaPart[] -> the synthetic user message that carries media for
 * user-fallback providers. The text note marks it harness-generated so the
 * model never reads it as something the person typed.
 */
function mediaUserMessage(names: string[], media: MediaPart[]): ModelMessage {
  return {
    role: "user",
    content: [
      {
        type: "text",
        text: `[attachment] tool results above returned media: ${names.join(", ")} — shown below as attached files`,
      },
      ...media.map((p) => mediaFilePart(p)),
    ],
  };
}

// toolName is recovered from the preceding assistant's tool_calls, which the
// context renderer always keeps paired (orphan repair lives in context/view).
export function toModelMessages(
  messages: ChatMessage[],
  routing: MediaRouting = "native",
): ModelMessage[] {
  const names = new Map<string, string>();
  for (const m of messages)
    for (const c of m.tool_calls ?? []) names.set(c.id, c.name);

  const out: ModelMessage[] = [];
  // user-fallback media from tool results queues here and flushes as ONE
  // user message before the next non-tool message (or at the end) — a turn
  // with three media-producing tools sends one attachment message, not three.
  // (Same shape opencode-v2's lowerToolMessages/flushAttachments uses.)
  const pendingMedia: { names: string[]; parts: MediaPart[] } = {
    names: [],
    parts: [],
  };
  const flushMedia = () => {
    if (!pendingMedia.parts.length) return;
    out.push(mediaUserMessage(pendingMedia.names, pendingMedia.parts));
    pendingMedia.names = [];
    pendingMedia.parts = [];
  };

  for (const m of messages) {
    if (m.role === "system") {
      flushMedia();
      out.push({ role: "system", content: m.content });
      continue;
    }
    if (m.role === "user") {
      flushMedia();
      // a user message may carry media (`@path` mentions): user content takes
      // file parts directly, so no user-fallback dance is needed here
      const userMedia = withData(m.media);
      if (userMedia.length) {
        out.push({
          role: "user",
          content: [
            { type: "text", text: m.content },
            ...userMedia.map((p) => mediaFilePart(p)),
          ],
        });
      } else {
        out.push({ role: "user", content: m.content });
      }
      continue;
    }
    if (m.role === "assistant") {
      flushMedia();
      if (!m.tool_calls?.length) {
        out.push({ role: "assistant", content: m.content });
        continue;
      }
      const parts: AssistantContent = [];
      if (m.content) parts.push({ type: "text", text: m.content });
      for (const c of m.tool_calls)
        parts.push({
          type: "tool-call",
          toolCallId: c.id,
          toolName: c.name,
          input: safeJson(c.arguments),
        });
      out.push({ role: "assistant", content: parts });
      continue;
    }
    // tool result
    out.push({
      role: "tool",
      content: [
        {
          type: "tool-result",
          toolCallId: m.tool_call_id!,
          toolName: names.get(m.tool_call_id!) ?? "unknown",
          // Media rides as file parts next to the text note — natively where
          // the SDK maps them, or queued for the deferred user message where
          // stringifying would feed the model raw base64 (see MediaRouting).
          output: toolOutput(m, routing),
        },
      ],
    });
    if (routing === "user-fallback" && m.media?.length) {
      const media = withData(m.media);
      if (!media.length) continue;
      pendingMedia.names.push(
        ...media.map((p) => `${p.filename ?? "attachment"} (${p.mimeType})`),
      );
      pendingMedia.parts.push(...media);
    }
  }
  flushMedia();
  return out;
}
