import { describe, expect, it } from "vitest";
import {
  firstCoverOf,
  mediaPathOf,
  mediaPathOfSegments,
  mediaSrc,
  mediaTypeOf,
  readCapped,
  storageBaseOf,
  unitCoverOf,
  unitPhotosOf,
  upstreamUrlOf,
} from "./media";

const COVER = "images/PropertySection/Unit/cover_20261128120000_a1b2c3.jpg";
const PHOTO = "images/PropertySection/Unit/pool_20261128120001_d4e5f6.webp";

describe("allow-list of stored photo paths", () => {
  it("keeps unit photos and the app's temp uploads", () => {
    expect(mediaPathOf(COVER)).toBe(COVER);
    expect(mediaPathOf(`/${PHOTO}`)).toBe(PHOTO);
    expect(mediaPathOf("images/PropertySection/TempMedia/a_1.PNG")).toBe(
      "images/PropertySection/TempMedia/a_1.PNG",
    );
    expect(mediaPathOf("images/PropertySection/Unit/صورة_1.jpeg")).toBe(
      "images/PropertySection/Unit/صورة_1.jpeg",
    );
  });

  it("keeps the business logo and stamp and the brand images, not the profile photo", () => {
    expect(mediaPathOf("images/Business/Logo/logo_1.png")).toBe("images/Business/Logo/logo_1.png");
    expect(mediaPathOf("images/Business/Seal/seal_1.webp")).toBe(
      "images/Business/Seal/seal_1.webp",
    );
    expect(mediaPathOf("images/Business/Profile/me.jpg")).toBeNull();
    expect(mediaPathOf("images/ERP/Warehouse/ProductBrand/b_20261206120000_x.png")).toBe(
      "images/ERP/Warehouse/ProductBrand/b_20261206120000_x.png",
    );
    expect(mediaPathOf("images/ERP/Warehouse/Product/p.png")).toBeNull();
    expect(mediaPathOf("images/Business/Seal/seal.svg")).toBeNull();
  });

  it("refuses other folders, other files and anything that could leave the storage", () => {
    for (const value of [
      null,
      42,
      "",
      "images/Users/passport.jpg", // another folder
      "images/PropertySection/Unit/videos/clip.mp4", // a video
      "images/PropertySection/Unit/logo.svg", // SVG can carry scripts
      "images/PropertySection/Unit/../../../etc/passwd.jpg",
      "images/PropertySection/Unit/./a.jpg",
      "images/PropertySection//a.jpg",
      "images/PropertySection/Unit/a.jpg?x=1",
      "images/PropertySection/Unit/a.jpg#x",
      "images/PropertySection/Unit/%2e%2e/a.jpg",
      "images\\PropertySection\\Unit\\a.jpg",
      "images/PropertySection/Unit/a\u0000.jpg",
      "https://evil.example/images/PropertySection/Unit/a.jpg",
      "//evil.example/images/PropertySection/Unit/a.jpg",
      "data:image/png;base64,AAAA",
      `images/PropertySection/${"a".repeat(600)}.jpg`,
    ]) {
      expect([value, mediaPathOf(value)]).toEqual([value, null]);
    }
  });

  it("builds same-origin URLs with every part encoded", () => {
    expect(mediaSrc(COVER)).toBe(`/media/${COVER}`);
    expect(mediaSrc("images/PropertySection/Unit/صورة 1.jpg")).toBe(
      "/media/images/PropertySection/Unit/%D8%B5%D9%88%D8%B1%D8%A9%201.jpg",
    );
    expect(mediaSrc("https://evil.example/a.jpg")).toBeNull();
  });

  it("reads the route's decoded segments and refuses an encoded slash inside one", () => {
    expect(mediaPathOfSegments(COVER.split("/"))).toBe(COVER);
    expect(mediaPathOfSegments(["images", "PropertySection/Unit", "a.jpg"])).toBeNull();
    expect(mediaPathOfSegments(["images", "PropertySection", "..", "x.jpg"])).toBeNull();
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
  });

  it("only ever appends the checked path to the configured base", () => {
    expect(upstreamUrlOf("http://back:3000/uploads", COVER)).toBe(
      `http://back:3000/uploads/${COVER}`,
    );
    expect(upstreamUrlOf("https://cdn.example/", "images/PropertySection/Unit/a b.png")).toBe(
      "https://cdn.example/images/PropertySection/Unit/a%20b.png",
    );
  });

  it("passes raster image types only", () => {
    expect(mediaTypeOf("image/jpeg")).toBe("image/jpeg");
    expect(mediaTypeOf("IMAGE/PNG; charset=binary")).toBe("image/png");
    expect(mediaTypeOf("image/webp")).toBe("image/webp");
    for (const type of ["image/svg+xml", "text/html", "application/octet-stream", "", null]) {
      expect(mediaTypeOf(type)).toBeNull();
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

describe("which photo a unit is shown with", () => {
  const unit = (patch: Record<string, unknown>) => ({ id: "u1", ...patch });

  it("shows the cover first, else the first gallery photo, else nothing", () => {
    expect(unitCoverOf(unit({ "main-image": COVER, images: [{ id: "i1", url: PHOTO }] }))).toBe(
      `/media/${COVER}`,
    );
    expect(unitCoverOf(unit({ "main-image": null, images: [{ id: "i1", url: PHOTO }] }))).toBe(
      `/media/${PHOTO}`,
    );
    expect(
      unitCoverOf(unit({ "main-image": "https://evil.example/a.jpg", images: [] })),
    ).toBeNull();
    expect(unitCoverOf(unit({}))).toBeNull();
  });

  it("lists the gallery photos with their ids and skips video rows and bad paths", () => {
    expect(
      unitPhotosOf(
        unit({
          images: [
            { id: "i1", url: PHOTO, video: null },
            { id: "i2", url: null, video: "images/PropertySection/Unit/videos/v.mp4" },
            { id: "i3", url: "images/Other/a.jpg" },
            { url: COVER },
            "junk",
          ],
        }),
      ),
    ).toEqual([
      { id: "i1", src: `/media/${PHOTO}` },
      { id: null, src: `/media/${COVER}` },
    ]);
    expect(unitPhotosOf(unit({ images: "x" }))).toEqual([]);
  });

  it("takes a property's cover from its first unit with a photo", () => {
    expect(firstCoverOf([unit({}), unit({ images: [{ id: "i1", url: PHOTO }] })])).toBe(
      `/media/${PHOTO}`,
    );
    expect(firstCoverOf([unit({})])).toBeNull();
    expect(firstCoverOf(undefined)).toBeNull();
  });
});
