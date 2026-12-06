import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

vi.mock("@/env", () => ({
  env: () => ({ API_URL: "http://back:3000", STORAGE_URL: "http://back:3000/uploads" }),
}));

const BANNER = "images/Banner/hero_20261206120000_a1b2c3.jpg";
const LOGO = "images/SettingsSection/Footer/logo_20261206120000_a1b2c3.svg";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

const fetchMock = vi.fn<typeof fetch>();
const get = (segments: string[]) =>
  GET(new Request("http://admin/media/x"), { params: Promise.resolve({ path: segments }) });
const upstream = (body: BodyInit | null, init: ResponseInit = {}) =>
  fetchMock.mockResolvedValueOnce(new Response(body, init));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("GET /media/[...path]", () => {
  it("fetches an allowed image from the configured storage only, without redirects", async () => {
    upstream(JPEG, { headers: { "Content-Type": "image/jpeg" } });
    const res = await get(BANNER.split("/"));
    expect(res.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://back:3000/uploads/${BANNER}`);
    expect(init).toMatchObject({ redirect: "error", cache: "no-store" });
    expect(init?.headers).toBeUndefined();
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(JPEG);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("serves an SVG footer logo with the sandbox CSP", async () => {
    upstream("<svg xmlns='http://www.w3.org/2000/svg'/>", {
      headers: { "Content-Type": "image/svg+xml" },
    });
    const res = await get(LOGO.split("/"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/svg+xml");
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
  });

  it("answers 404 for paths outside the allow-list without calling anyone", async () => {
    for (const segments of [
      ["images", "Users", "passport.jpg"],
      ["images", "Banner", "..", "..", "secret.jpg"],
      ["images", "Banner/x", "a.jpg"],
      ["images", "Banner", "logo.svg"],
      ["evil.example", "images", "Banner", "a.jpg"],
    ]) {
      expect([segments.join("/"), (await get(segments)).status]).toEqual([
        segments.join("/"),
        404,
      ]);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses what the storage answers when it is not an allowed image", async () => {
    upstream("<svg onload=alert(1)>", { headers: { "Content-Type": "image/svg+xml" } });
    expect((await get(BANNER.split("/"))).status).toBe(502);
    upstream("<html>", { headers: { "Content-Type": "text/html" } });
    expect((await get(BANNER.split("/"))).status).toBe(502);
    upstream(new Uint8Array(10), {
      headers: { "Content-Type": "image/png", "Content-Length": String(11 * 1024 * 1024) },
    });
    expect((await get(BANNER.split("/"))).status).toBe(502);
  });

  it("passes the storage's 404 and turns other failures into 502", async () => {
    upstream(null, { status: 404 });
    expect((await get(BANNER.split("/"))).status).toBe(404);
    upstream(null, { status: 500 });
    expect((await get(BANNER.split("/"))).status).toBe(502);
    fetchMock.mockRejectedValueOnce(new Error("down"));
    expect((await get(BANNER.split("/"))).status).toBe(502);
  });
});
