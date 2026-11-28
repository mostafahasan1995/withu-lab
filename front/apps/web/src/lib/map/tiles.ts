/** Highest zoom of the vector tile source; the map over-zooms past it. */
export const MAX_ZOOM = 14;

/** Parses z/x/y.pbf; null for anything that is not a tile address of the source. */
export function parseTile(z: string, x: string, y: string) {
  const match = /^(\d{1,5})\.pbf$/.exec(y);
  if (!/^\d{1,2}$/.test(z) || !/^\d{1,5}$/.test(x) || !match) return null;
  const zoom = Number(z);
  const size = 2 ** zoom;
  const col = Number(x);
  const row = Number(match[1]);
  if (zoom > MAX_ZOOM || col >= size || row >= size) return null;
  return { z: zoom, x: col, y: row };
}
