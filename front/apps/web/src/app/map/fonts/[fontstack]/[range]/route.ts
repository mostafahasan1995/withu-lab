import "server-only";
import { parseGlyphs } from "@/lib/map/fonts";

/**
 * Same-origin proxy for the glyphs (letters) of the location pickers' street and area names
 * (OpenFreeMap fonts, free, no API key). The browser's CSP only allows `connect-src 'self'`, so
 * the map asks this route and the server fetches the glyph range. Only the label fonts and
 * 256-glyph ranges are forwarded.
 */

const UPSTREAM = "https://tiles.openfreemap.org/fonts";
const TIMEOUT_MS = 8000;

type Context = { params: Promise<{ fontstack: string; range: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { fontstack, range } = await params;
  const glyphs = parseGlyphs(fontstack, range);
  if (!glyphs) return new Response(null, { status: 404 });
  try {
    const url = `${UPSTREAM}/${encodeURIComponent(glyphs.font)}/${glyphs.start}-${glyphs.end}.pbf`;
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return new Response(null, { status: res.status === 404 ? 404 : 502 });
    return new Response(await res.arrayBuffer(), {
      headers: {
        "Content-Type": "application/x-protobuf",
        "Cache-Control": "public, max-age=604800, stale-while-revalidate=2592000",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
