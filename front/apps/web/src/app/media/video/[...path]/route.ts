import "server-only";
import { env } from "@/env";
import {
  byteRangeOf,
  storageBaseOf,
  upstreamUrlOf,
  VIDEO_MAX_BYTES,
  videoPathOfSegments,
  videoTypeOf,
} from "@/lib/media";

/**
 * Same-origin proxy for unit videos (the stay page's "عرض الفيديو"), like ../../[...path] for
 * photos: the CSP only allows `media-src 'self'`. Only paths of the unit video folder with a video
 * extension are forwarded to the storage base URL of the server's environment, with the
 * visitor's byte range (the player seeks with ranges) and no other header of the visitor. Only
 * MP4 / WebM / QuickTime answers of at most 60 MB are streamed back; no redirect is followed.
 */

const TIMEOUT_MS = 15000;
const CACHE = "public, max-age=86400";

type Context = { params: Promise<{ path: string[] }> };

const empty = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request, { params }: Context) {
  const path = videoPathOfSegments((await params).path);
  if (!path) return empty(404);
  const range = byteRangeOf(request.headers.get("range"));
  try {
    const res = await fetch(upstreamUrlOf(storageBaseOf(env()), path), {
      redirect: "error",
      cache: "no-store",
      headers: range ? { Range: range } : {},
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      await res.body?.cancel();
      return empty(res.status === 404 ? 404 : res.status === 416 ? 416 : 502);
    }
    const type = videoTypeOf(res.headers.get("content-type"));
    const length = Number(res.headers.get("content-length") ?? 0);
    const total = Number(res.headers.get("content-range")?.split("/")[1] ?? length);
    if (!type || !res.body || length > VIDEO_MAX_BYTES || total > VIDEO_MAX_BYTES) {
      await res.body?.cancel();
      return empty(502);
    }
    const headers = new Headers({
      "Content-Type": type,
      "Accept-Ranges": "bytes",
      "Cache-Control": CACHE,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
    });
    if (length) headers.set("Content-Length", String(length));
    const contentRange = res.headers.get("content-range");
    if (res.status === 206 && contentRange) headers.set("Content-Range", contentRange);
    return new Response(res.body, { status: res.status === 206 ? 206 : 200, headers });
  } catch {
    return empty(502);
  }
}
