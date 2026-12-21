/**
 * Images of the site settings (banners, footer logo and social icons) and the photos of the units
 * waiting for approval (`/properties`). The backend stores and
 * returns relative paths (e.g. `images/Banner/hero_20261206120000_a1b2c3.jpg`). The browser loads
 * them from this app's own origin as `/media/<path>` (the CSP only allows `img-src 'self'`, see
 * @withu/config/next); src/app/media/[...path]/route.ts fetches the file from the storage base
 * URL of the server's environment (STORAGE_URL, src/env.ts). The host never comes from the
 * request, and only the allowed folders and image types pass, so it is not an open proxy.
 * Same rules as apps/web/src/lib/media.ts, with the admin's folders.
 */

export const MEDIA_ROUTE = "/media";

/** Storage folders the proxy serves: banners, the footer logo and social icons, unit photos. */
export const MEDIA_PREFIXES = [
  "images/Banner/",
  "images/SettingsSection/Footer/",
  "images/PropertySection/",
] as const;

/**
 * The footer logo may be an SVG (the design's PNG / JPG / SVG). SVG passes only from this folder
 * and is answered with a sandbox CSP, so it is only ever drawn as an image, never run.
 */
const SVG_PREFIX = "images/SettingsSection/Footer/";

/** Raster types the proxy may answer with; SVG only for the footer folder (above). */
export const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
const SVG_TYPE = "image/svg+xml";

/** Largest file the proxy passes on (the backend takes images of up to 10 MB). */
export const MEDIA_MAX_BYTES = 10 * 1024 * 1024;

const EXTENSION = /\.(jpe?g|png|webp|gif)$/i;
const SVG_EXTENSION = /\.svg$/i;
const MAX_PATH = 512;
/** Backslashes, query, fragment and percent signs (stored names never have them). */
const UNSAFE = /[\\?#%]/;
const SCHEME = /^[a-z][a-z\d+.-]*:/i;
const hasControl = (text: string) =>
  [...text].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f);

/** True for a stored path the proxy may answer as SVG. */
export const isSvgPath = (path: string) => path.startsWith(SVG_PREFIX) && SVG_EXTENSION.test(path);

/** A stored path as the backend returns it -> the same path when it may be shown, else null. */
export function mediaPathOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = value.trim().replace(/^\/+/, "");
  if (!path || path.length > MAX_PATH || UNSAFE.test(path) || hasControl(path)) return null;
  if (SCHEME.test(path)) return null;
  if (path.split("/").some((part) => part === "" || part === "." || part === "..")) return null;
  if (!MEDIA_PREFIXES.some((prefix) => path.startsWith(prefix))) return null;
  return EXTENSION.test(path) || isSvgPath(path) ? path : null;
}

const encoded = (path: string) => path.split("/").map(encodeURIComponent).join("/");

/** Same-origin URL of a stored image (`/media/<path>`, each part encoded), or null. */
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

/**
 * `image/jpeg; charset=x` -> `image/jpeg` when the proxy may answer with it for `path`, else
 * null. SVG only for an SVG path of the footer folder.
 */
export function mediaTypeOf(header: string | null, path = ""): string | null {
  const type = (header ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (type === SVG_TYPE) return isSvgPath(path) ? SVG_TYPE : null;
  return (MEDIA_TYPES as readonly string[]).includes(type) ? type : null;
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
