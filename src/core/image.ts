/**
 * Wire-side image transcoding: a smaller copy for the provider request.
 *
 * Why this exists: the request body is JSON, so every visible attachment rides
 * as base64 (4/3 of the raw bytes). A long session that accumulates screenshots
 * passes the endpoint's body cap and the whole turn dies with `HTTP 413` — a
 * real session hit 69.1 MB of base64 against a 64 MiB cap, with 116 images.
 *
 * The stored bytes are never touched: `media_blobs` keeps the original file at
 * full resolution and its original codec, which is what `/undo`, share pages
 * and the TUI read. Only the request copy is re-encoded, cached per blob ref,
 * and dies with the step.
 *
 * The two rules, both measured (see the numbers on each):
 *
 * - PNG -> WebP **lossless**. Measured 0.60x over 30 real screenshots, and
 *   pixel-exact, which matters for text in a screenshot. Deliberately NOT
 *   resized: Lanczos resampling invents colours, and an exact-matching codec
 *   then pays for them — resizing actually GREW two of six test files
 *   (792K -> 826K, 1065K -> 1091K). Vision models downscale past 1568 px on
 *   their own side anyway, so resizing buys nothing and can cost.
 *
 * - JPEG -> WebP q90, long edge <= 1568. A JPEG cannot go lossless: the source
 *   is already lossy, so a lossless re-encode preserves the existing artifacts
 *   AND balloons the size (measured 3.6x: 112K -> 409K, 382K -> 1418K). Resizing
 *   is worthwhile here and costs ~30 ms, so it pays for itself.
 *
 * Everything else passes through. WebP is already WebP; GIF may be animated and
 * re-encoding would silently drop the animation; audio, video and PDF are not
 * images and have no lossless equivalent (compressed audio has no redundancy
 * left, and FLAC/FFV1 are larger and not accepted as model input).
 */
export interface WireImage {
  mimeType: string;
  data: string; // base64
}

/** Long edge a vision model will downscale to anyway (Claude standard tier). */
const LONG_EDGE = 1568;

/**
 * Re-encode one image for the request, or `null` to send the original.
 *
 * `null` is the answer whenever transcoding cannot help: an unsupported type, a
 * host without `Bun.Image`, an encoder failure, or an output that is not
 * actually smaller. Callers pass the original through — a provider request must
 * never fail because an optimization did.
 */
export async function shrinkImage(
  raw: Uint8Array,
  mimeType: string,
): Promise<WireImage | null> {
  const lossless = mimeType === "image/png";
  const lossy = mimeType === "image/jpeg";
  if (!lossless && !lossy) return null;
  // Bun.Image ships with the runtime (libspng/libjpeg-turbo/libwebp, worker
  // thread). Absent on an older bun or a non-bun host: pass through.
  if (typeof Bun?.Image !== "function") return null;
  try {
    const src = new Bun.Image(raw);
    const pipeline = lossy
      ? src
          // Both edges: `undefined` height disabled resizing for portrait
          // images, leaving a tall screenshot above the long-edge cap.
          .resize(LONG_EDGE, LONG_EDGE, {
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 90 })
      : src.webp({ lossless: true });
    const out = await pipeline.bytes();
    // Trust the scale, not the theory: keep the original whenever the encode
    // did not actually save bytes.
    if (out.byteLength >= raw.byteLength) return null;
    return {
      mimeType: "image/webp",
      data: Buffer.from(out).toString("base64"),
    };
  } catch {
    return null;
  }
}
