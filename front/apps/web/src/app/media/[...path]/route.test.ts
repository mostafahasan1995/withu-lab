import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

vi.mock("@/env", () => ({
  env: () => ({ API_URL: "http://back:3000", STORAGE_URL: "http://back:3000/uploads" }),
}));

const PATH = "images/PropertySection/Unit/cover_20261128120000_a1b2c3.jpg";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

const fetchMock = vi.fn<typeof fetch>();
const get = (segments: string[]) =>
  GET(new Request("http://web/media/x"), { params: Promise.resolve({ path: segments }) });
const upstream = (body: BodyInit | null, init: ResponseInit = {}) =>
  fetchMock.mockResolvedValueOnce(new Response(body, init));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("GET /media/[...path]", () => {
  it("fetches an allowed photo from the configured storage only, without redirects", async () => {
    upstream(JPEG, { headers: { "Content-Type": "image/jpeg", ETag: '"x"' } });
    const res = await get(PATH.split("/"));

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://back:3000/uploads/${PATH}`);
    expect(init).toMatchObject({ redirect: "error", cache: "no-store" });
    expect(init?.headers).toBeUndefined(); // no cookie or header of the visitor goes upstream
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(JPEG);
    expect(Object.fromEntries(res.headers)).toEqual({
      "content-type": "image/jpeg",
      "content-length": String(JPEG.byteLength),
      "cache-control": "public, max-age=86400, stale-while-revalidate=604800",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "cross-origin-resource-policy": "same-origin",
    });
  });

  it("answers 404 for paths outside the allow-list without calling anyone", async () => {
    for (const segments of [
      ["images", "Users", "passport.jpg"],
      ["images", "PropertySection", "Unit", "..", "..", "secret.jpg"],
      ["images", "PropertySection%2FUnit", "a.jpg"],
      ["images", "PropertySection/Unit", "a.jpg"],
      ["images", "PropertySection", "Unit", "logo.svg"],
      ["images", "PropertySection", "Unit", "videos", "clip.mp4"],
      ["https:", "", "evil.example", "images", "PropertySection", "a.jpg"],
      ["evil.example", "images", "PropertySection", "a.jpg"],
    ]) {
      const res = await get(segments);
      expect([segments.join("/"), res.status]).toEqual([segments.join("/"), 404]);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses what the storage answers when it is not a small raster image", async () => {
    upstream("<svg onload=alert(1)>", { headers: { "Content-Type": "image/svg+xml" } });
    expect((await get(PATH.split("/"))).status).toBe(502);

    upstream("<html>", { headers: { "Content-Type": "text/html" } });
    expect((await get(PATH.split("/"))).status).toBe(502);

    upstream(new Uint8Array(10), {
      headers: { "Content-Type": "image/png", "Content-Length": String(11 * 1024 * 1024) },
    });
    expect((await get(PATH.split("/"))).status).toBe(502);

    // No Content-Length: the body is read up to the cap only.
    const big = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < 11; i++) controller.enqueue(new Uint8Array(1024 * 1024));
        controller.close();
      },
    });
    upstream(big, { headers: { "Content-Type": "image/webp" } });
    expect((await get(PATH.split("/"))).status).toBe(502);
  });

  it("passes a missing file on as 404 and any other failure as 502", async () => {
    upstream(null, { status: 404 });
    expect((await get(PATH.split("/"))).status).toBe(404);
    upstream(null, { status: 500 });
    expect((await get(PATH.split("/"))).status).toBe(502);
    fetchMock.mockRejectedValueOnce(new TypeError("redirect"));
    const failed = await get(PATH.split("/"));
    expect(failed.status).toBe(502);
    expect(failed.headers.get("cache-control")).toBe("no-store");
  });
});
