import { describe, expect, it } from "vitest";
import {
  mediaPathOf,
  mediaPathOfSegments,
  mediaSrc,
  mediaTypeOf,
  readCapped,
  storageBaseOf,
  upstreamUrlOf,
} from "./media";

const BANNER = "images/Banner/hero_20261206120000_a1b2c3.jpg";
const LOGO = "images/SettingsSection/Footer/logo_20261206120000_a1b2c3.svg";

describe("allow-list of stored image paths", () => {
  it("keeps banner images and the footer images (an SVG logo there too)", () => {
    expect(mediaPathOf(BANNER)).toBe(BANNER);
    expect(mediaPathOf(`/${BANNER}`)).toBe(BANNER);
    expect(mediaPathOf("images/SettingsSection/Footer/f_1.webp")).toBe(
      "images/SettingsSection/Footer/f_1.webp",
    );
    expect(mediaPathOf(LOGO)).toBe(LOGO);
  });

  it("keeps the unit photos of the approvals page, not as SVG", () => {
    expect(mediaPathOf("images/PropertySection/Unit/a.jpg")).toBe(
      "images/PropertySection/Unit/a.jpg",
    );
    expect(mediaPathOf("images/PropertySection/Unit/a.svg")).toBeNull();
  });

  it("refuses other folders, SVG outside the footer and anything that could leave the storage", () => {
    for (const value of [
      null,
      42,
      "",
      "images/Users/passport.jpg",
      "images/HR/Files/a.jpg", // a web app folder, not the admin's
      "images/Banner/hero.svg", // SVG only for the footer
      "images/Banner/clip.mp4",
      "images/Banner/../../../etc/passwd.jpg",
      "images/Banner/./a.jpg",
      "images//Banner/a.jpg",
      "images/Banner/a.jpg?x=1",
      "images/Banner/%2e%2e/a.jpg",
      "images\\Banner\\a.jpg",
      "images/Banner/a\u0000.jpg",
      "https://evil.example/images/Banner/a.jpg",
      "//evil.example/images/Banner/a.jpg",
      "data:image/png;base64,AAAA",
      `images/Banner/${"a".repeat(600)}.jpg`,
    ]) {
      expect([value, mediaPathOf(value)]).toEqual([value, null]);
    }
  });

  it("builds same-origin URLs with every part encoded", () => {
    expect(mediaSrc(BANNER)).toBe(`/media/${BANNER}`);
    expect(mediaSrc("images/Banner/صورة 1.jpg")).toBe(
      "/media/images/Banner/%D8%B5%D9%88%D8%B1%D8%A9%201.jpg",
    );
    expect(mediaSrc("https://evil.example/a.jpg")).toBeNull();
  });

  it("reads the route's decoded segments and refuses an encoded slash inside one", () => {
    expect(mediaPathOfSegments(BANNER.split("/"))).toBe(BANNER);
    expect(mediaPathOfSegments(["images", "Banner/x", "a.jpg"])).toBeNull();
    expect(mediaPathOfSegments([])).toBeNull();
    expect(mediaPathOfSegments(undefined)).toBeNull();
  });
});

describe("upstream of the proxy", () => {
  it("uses STORAGE_URL, else the backend's /uploads", () => {
    expect(storageBaseOf({ STORAGE_URL: "http://back:3000/uploads/", API_URL: "http://x" })).toBe(
      "http://back:3000/uploads",
    );
    expect(storageBaseOf({ API_URL: "http://back:3000/" })).toBe("http://back:3000/uploads");
    expect(upstreamUrlOf("http://back:3000/uploads", BANNER)).toBe(
      `http://back:3000/uploads/${BANNER}`,
    );
  });

  it("passes raster images, and SVG only for an SVG footer path", () => {
    expect(mediaTypeOf("image/jpeg", BANNER)).toBe("image/jpeg");
    expect(mediaTypeOf("IMAGE/PNG; charset=binary", BANNER)).toBe("image/png");
    expect(mediaTypeOf("image/svg+xml", LOGO)).toBe("image/svg+xml");
    expect(mediaTypeOf("image/svg+xml", BANNER)).toBeNull();
    expect(mediaTypeOf("image/svg+xml", "images/SettingsSection/Footer/a.png")).toBeNull();
    for (const type of ["text/html", "application/octet-stream", "", null]) {
      expect(mediaTypeOf(type, LOGO)).toBeNull();
    }
  });

  it("reads a body up to the cap and stops past it", async () => {
    const stream = (...parts: number[]) =>
      new ReadableStream<Uint8Array>({
        start(controller) {
          for (const size of parts) controller.enqueue(new Uint8Array(size).fill(7));
          controller.close();
        },
      });
    expect((await readCapped(stream(3, 4), 7))?.byteLength).toBe(7);
    expect(await readCapped(stream(3, 5), 7)).toBeNull();
    expect((await readCapped(null, 7))?.byteLength).toBe(0);
  });
});
