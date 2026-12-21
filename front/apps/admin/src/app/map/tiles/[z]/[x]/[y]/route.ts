import "server-only";
import { parseTile } from "@/lib/map/tiles";

/**
 * Same-origin proxy for the booking map's vector tiles (OpenFreeMap, free, no API key), as in apps/web.
 * The browser's CSP only allows `connect-src 'self'`, so the map asks this route and the server
 * fetches the tile. Only valid z/x/y tile addresses are forwarded; nothing else reaches upstream.
 */

const TILEJSON_URL = "https://tiles.openfreemap.org/planet";
const UPSTREAM_ORIGIN = "https://tiles.openfreemap.org/";
const TEMPLATE_TTL_MS = 6 * 60 * 60 * 1000;
const TIMEOUT_MS = 8000;

/** The tile URL template changes with every OpenFreeMap data release, so it is looked up. */
let template: { url: string; expires: number } | null = null;

async function tileTemplate(): Promise<string> {
  if (template && template.expires > Date.now()) return template.url;
  const res = await fetch(TILEJSON_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`tilejson ${res.status}`);
  const body: unknown = await res.json();
  const tiles = (body as { tiles?: unknown }).tiles;
  const url = Array.isArray(tiles) ? tiles[0] : null;
  if (typeof url !== "string" || !url.startsWith(UPSTREAM_ORIGIN)) throw new Error("tilejson");
  template = { url, expires: Date.now() + TEMPLATE_TTL_MS };
  return url;
}

type Context = { params: Promise<{ z: string; x: string; y: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { z, x, y } = await params;
  const tile = parseTile(z, x, y);
  if (!tile) return new Response(null, { status: 404 });
  try {
    const url = (await tileTemplate())
      .replace("{z}", String(tile.z))
      .replace("{x}", String(tile.x))
      .replace("{y}", String(tile.y));
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    // Empty ocean/desert tiles come back as 204 or 404; the map treats both as "no data".
    if (!res.ok) return new Response(null, { status: res.status === 404 ? 404 : 502 });
    return new Response(await res.arrayBuffer(), {
      headers: {
        "Content-Type": "application/x-protobuf",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
