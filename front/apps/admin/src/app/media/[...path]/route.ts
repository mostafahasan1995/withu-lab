import "server-only";
import { env } from "@/env";
import {
  MEDIA_MAX_BYTES,
  mediaPathOfSegments,
  mediaTypeOf,
  readCapped,
  storageBaseOf,
  upstreamUrlOf,
} from "@/lib/media";

/**
 * Same-origin proxy for the site settings images (banners, footer logo and icons): the CSP only
 * allows `img-src 'self'`, so pages show `/media/<stored path>` and this route fetches the file
 * from the storage base URL of the server's environment (src/lib/media.ts). Not an open proxy:
 * the host is never taken from the request, only paths under the allowed folders with an image
 * extension are forwarded, no redirect is followed, only image answers of at most 10 MB are
 * passed on, and no header of the visitor (cookies) reaches the storage. The answer carries a
 * sandbox CSP, so an SVG logo opened on its own cannot run anything.
 */

const TIMEOUT_MS = 8000;
const CACHE = "public, max-age=86400, stale-while-revalidate=604800";

type Context = { params: Promise<{ path: string[] }> };

const empty = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(_request: Request, { params }: Context) {
  const path = mediaPathOfSegments((await params).path);
  if (!path) return empty(404);
  try {
    const res = await fetch(upstreamUrlOf(storageBaseOf(env()), path), {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      await res.body?.cancel();
      return empty(res.status === 404 ? 404 : 502);
    }
    const type = mediaTypeOf(res.headers.get("content-type"), path);
    const length = Number(res.headers.get("content-length") ?? 0);
    if (!type || length > MEDIA_MAX_BYTES) {
      await res.body?.cancel();
      return empty(502);
    }
    const bytes = await readCapped(res.body, MEDIA_MAX_BYTES);
    if (!bytes) return empty(502);
    return new Response(bytes, {
      headers: {
        "Content-Type": type,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": CACHE,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch {
    return empty(502);
  }
}
