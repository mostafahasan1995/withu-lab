/**
 * Unit photos. The backend stores and returns relative paths (`main-image` and `images[].url`
 * of a unit, e.g. `images/PropertySection/Unit/photo_20261128120000_a1b2c3.jpg`). The browser
 * loads them from this app's own origin as `/media/<path>` (the CSP only allows `img-src 'self'`,
 * see @withu/config/next); src/app/media/[...path]/route.ts fetches the file from the storage
 * base URL of the server's environment (STORAGE_URL, src/env.ts). The host never comes from the
 * request, and only the allowed folders and image types pass, so it is not an open proxy.
 */

export const MEDIA_ROUTE = "/media";

/**
 * Storage folders the proxy serves: unit photos and the app's temp uploads (lookups too), the
 * image files of the HR settings page, the business logo and stamp (account settings), the
 * business profile photo (the public host profile; the backend sends it on public answers), the
 * product brand images (product settings), the banner photos of the home page's sliders, and the
 * images sent in conversations (design A09 chat).
 */
export const MEDIA_PREFIXES = [
  "images/PropertySection/",
  "images/HR/Files/",
  "images/Business/Logo/",
  "images/Business/Seal/",
  "images/Business/Profile/",
  "images/ERP/Warehouse/ProductBrand/",
  "images/Banner/",
  "images/Chat/",
] as const;

/** What the proxy may answer with; anything else from the storage is refused. */
export const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

/** Largest file the proxy passes on (the backend takes photos of up to 5 MB). */
export const MEDIA_MAX_BYTES = 10 * 1024 * 1024;

const EXTENSION = /\.(jpe?g|png|webp|gif)$/i;
const MAX_PATH = 512;
/** Backslashes, query, fragment and percent signs (stored names never have them). */
const UNSAFE = /[\\?#%]/;
const SCHEME = /^[a-z][a-z\d+.-]*:/i;
const hasControl = (text: string) =>
  [...text].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f);

/** A stored path as the backend returns it -> the same path when it may be shown, else null. */
export function mediaPathOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = value.trim().replace(/^\/+/, "");
  if (!path || path.length > MAX_PATH || UNSAFE.test(path) || hasControl(path)) return null;
  if (SCHEME.test(path)) return null;
  if (path.split("/").some((part) => part === "" || part === "." || part === "..")) return null;
  if (!MEDIA_PREFIXES.some((prefix) => path.startsWith(prefix))) return null;
  return EXTENSION.test(path) ? path : null;
}

const encoded = (path: string) => path.split("/").map(encodeURIComponent).join("/");

/** Same-origin URL of a stored photo (`/media/<path>`, each part encoded), or null. */
export function mediaSrc(value: unknown): string | null {
  const path = mediaPathOf(value);
  return path ? `${MEDIA_ROUTE}/${encoded(path)}` : null;
}

/** The route's `[...path]` segments (already decoded) -> the stored path, or null. */
export function mediaPathOfSegments(segments: string[] | undefined): string | null {
  // An encoded slash inside one segment would change the folder: refused.
  if (!segments?.length || segments.some((part) => part.includes("/"))) return null;
  return mediaPathOf(segments.join("/"));
}

/** Storage base URL as seen from this server: STORAGE_URL, else the backend's `/uploads`. */
export function storageBaseOf(env: { STORAGE_URL?: string; API_URL: string }): string {
  return (env.STORAGE_URL ?? `${env.API_URL.replace(/\/+$/, "")}/uploads`).replace(/\/+$/, "");
}

/** Where the proxy fetches a stored path: the base URL plus the encoded path. */
export function upstreamUrlOf(base: string, path: string): string {
  return `${base.replace(/\/+$/, "")}/${encoded(path)}`;
}

/** `image/jpeg; charset=x` -> `image/jpeg` when the proxy may answer with it, else null. */
export function mediaTypeOf(header: string | null): (typeof MEDIA_TYPES)[number] | null {
  const type = (header ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  return (MEDIA_TYPES as readonly string[]).includes(type)
    ? (type as (typeof MEDIA_TYPES)[number])
    : null;
}

/** The whole body, or null as soon as it is larger than `max` bytes (the rest is not read). */
export async function readCapped(
  body: ReadableStream<Uint8Array> | null,
  max: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!body) return new Uint8Array();
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/* ---------- unit videos ---------- */

/** Folder of the unit videos (`images[].video` of a unit), the only videos the proxy serves. */
export const VIDEO_PREFIX = "images/PropertySection/Unit/videos/";
/** Same-origin route of a unit video (src/app/media/video/[...path]/route.ts). */
export const VIDEO_ROUTE = "/media/video";
/** What the video proxy may answer with. */
export const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"] as const;
/** Largest video the proxy passes on (the backend takes videos of up to 50 MB). */
export const VIDEO_MAX_BYTES = 60 * 1024 * 1024;
const VIDEO_EXTENSION = /\.(mp4|m4v|webm|mov)$/i;

/** A stored unit video path -> the same path when it may be played, else null. */
export function videoPathOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = value.trim().replace(/^\/+/, "");
  if (!path || path.length > MAX_PATH || UNSAFE.test(path) || hasControl(path)) return null;
  if (SCHEME.test(path)) return null;
  if (path.split("/").some((part) => part === "" || part === "." || part === "..")) return null;
  if (!path.startsWith(VIDEO_PREFIX)) return null;
  return VIDEO_EXTENSION.test(path) ? path : null;
}

/** Same-origin URL of a stored unit video (`/media/video/<path>`), or null. */
export function videoSrc(value: unknown): string | null {
  const path = videoPathOf(value);
  return path ? `${VIDEO_ROUTE}/${encoded(path)}` : null;
}

/** The video route's `[...path]` segments -> the stored path, or null. */
export function videoPathOfSegments(segments: string[] | undefined): string | null {
  if (!segments?.length || segments.some((part) => part.includes("/"))) return null;
  return videoPathOf(segments.join("/"));
}

/** `video/webm; codecs=x` -> `video/webm` when the proxy may answer with it, else null. */
export function videoTypeOf(header: string | null): (typeof VIDEO_TYPES)[number] | null {
  const type = (header ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  return (VIDEO_TYPES as readonly string[]).includes(type)
    ? (type as (typeof VIDEO_TYPES)[number])
    : null;
}

/** A single `bytes=` range of the request (forwarded to the storage), else null. */
export function byteRangeOf(header: string | null): string | null {
  const value = (header ?? "").trim();
  return /^bytes=\d*-\d*$/.test(value) && value !== "bytes=-" ? value : null;
}

/** A gallery photo of a unit: its `images` row id (to remove it) and its URL. */
export type UnitPhoto = { id: string | null; src: string };

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);

/** Gallery photos of a unit row (`images[]`, oldest first); rows that only hold a video are skipped. */
export function unitPhotosOf(row: Row): UnitPhoto[] {
  const images = Array.isArray(row.images) ? row.images.filter(isRow) : [];
  return images.flatMap((image) => {
    const src = mediaSrc(image.url);
    const id = typeof image.id === "string" && image.id ? image.id : null;
    return src ? [{ id, src }] : [];
  });
}

/** The photo a unit row is shown with: its cover (`main-image`), else its first gallery photo. */
export function unitCoverOf(row: Row): string | null {
  return mediaSrc(row["main-image"]) ?? unitPhotosOf(row)[0]?.src ?? null;
}

/** The first unit photo of a list of unit rows (a property's cover), or null. */
export function firstCoverOf(units: unknown): string | null {
  const rows = Array.isArray(units) ? units.filter(isRow) : [];
  for (const unit of rows) {
    const cover = unitCoverOf(unit);
    if (cover) return cover;
  }
  return null;
}
