/**
 * Media file kinds and whether the active model accepts them as input.
 *
 * Shared by `read`, `fetch` and `@path` mentions so the three agree on what
 * counts as media and on which model can take it. A mention of an audio file
 * on an image-only model must fail with the same answer `read` gives.
 */
import { lookupModel } from "../providers/models.ts";

export type MediaKind = "image" | "video" | "audio" | "pdf";

/** Media files a model can receive, by extension -> [kind, IANA type]. */
const MEDIA_TYPES: Record<string, [MediaKind, string]> = {
  png: ["image", "image/png"],
  jpg: ["image", "image/jpeg"],
  jpeg: ["image", "image/jpeg"],
  gif: ["image", "image/gif"],
  webp: ["image", "image/webp"],
  bmp: ["image", "image/bmp"],
  ico: ["image", "image/x-icon"],
  avif: ["image", "image/avif"],
  mp4: ["video", "video/mp4"],
  webm: ["video", "video/webm"],
  mov: ["video", "video/quicktime"],
  mkv: ["video", "video/x-matroska"],
  avi: ["video", "video/x-msvideo"],
  mp3: ["audio", "audio/mpeg"],
  wav: ["audio", "audio/wav"],
  ogg: ["audio", "audio/ogg"],
  flac: ["audio", "audio/flac"],
  m4a: ["audio", "audio/mp4"],
  aac: ["audio", "audio/aac"],
  // documents: `pdf` is its own catalog modality (see models.ts ModelInfo.pdf),
  // NOT a flavour of `vision` — plenty of vision models take an image and
  // refuse a pdf, so gating this on vision would attach a file the endpoint
  // then rejects with an opaque 400.
  pdf: ["pdf", "application/pdf"],
};

export function mediaTypeOf(p: string): [MediaKind, string] | null {
  const ext = p.split(".").pop()?.toLowerCase() ?? "";
  return MEDIA_TYPES[ext] ?? null;
}

/**
 * Does `model` accept this kind of media input? Fails safe (false) on an
 * unknown model: an attachment a text-only model cannot parse would be dropped
 * silently or fail the whole request.
 */
export function modelAcceptsMediaKind(
  kind: MediaKind,
  model: string | undefined,
): boolean {
  if (!model) return false;
  const info = lookupModel(model);
  return kind === "image"
    ? !!info.vision
    : kind === "video"
      ? !!info.video
      : kind === "audio"
        ? !!info.audio
        : !!info.pdf;
}

/** Largest single file a mention may attach (the `read` tool's cap). */
export const MAX_ATTACH_BYTES = 10_000_000;
