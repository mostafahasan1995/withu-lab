import { describe, expect, it } from "vitest";
import { UNIT_ID } from "@/test/business-properties";
import {
  parseUnitPhotos,
  photoProblem,
  pickedFiles,
  PHOTO_MAX_BYTES,
  unitPhotosBody,
  type UnitPhotosInput,
} from "./unit-photos";

const MB = 1024 * 1024;
const photo = (name: string, size = 1000, type = "image/jpeg") =>
  new File([new Uint8Array(size)], name, { type });
/** What a browser posts for a file input nobody used. */
const unused = () => new File([], "", { type: "application/octet-stream" });
/** The same empty input as a server action receives it (QA B7: it has a name). */
const unusedNamed = () => new File([], "undefined", { type: "application/octet-stream" });

function formWith(fields: Record<string, (File | string)[]>): FormData {
  const form = new FormData();
  for (const [name, values] of Object.entries(fields)) {
    for (const value of values) form.append(name, value);
  }
  return form;
}

const entries = (body: FormData | null) =>
  body ? [...body.entries()].map(([k, v]) => [k, typeof v === "string" ? v : v.name]) : null;

describe("unit photo rules (same as the backend's)", () => {
  it("takes JPEG, PNG and WebP up to 5 MB, ten per save", () => {
    const ok = ["a.jpg", "b.png", "c.webp"].map((n, i) =>
      photo(n, PHOTO_MAX_BYTES, ["image/jpeg", "image/png", "image/webp"][i]),
    );
    expect(photoProblem(ok)).toBeNull();
    expect(photoProblem([photo("a.svg", 10, "image/svg+xml")])).toBe("photo_type");
    expect(photoProblem([photo("a.gif", 10, "image/gif")])).toBe("photo_type");
    expect(photoProblem([photo("big.jpg", PHOTO_MAX_BYTES + 1)])).toBe("photo_size");
    expect(photoProblem(Array.from({ length: 11 }, (_, i) => photo(`${i}.jpg`)))).toBe(
      "photo_count",
    );
    expect(photoProblem([photo("a.jpg"), photo("b.jpg")], 1)).toBe("photo_count");
  });
});

describe("parseUnitPhotos", () => {
  it("ignores empty file inputs and keeps the ticked photos to remove", () => {
    const parsed = parseUnitPhotos(
      formWith({
        coverImage: [unused()],
        images: [photo("pool.jpg"), unused()],
        removeImages: [UNIT_ID, UNIT_ID],
      }),
    );
    expect(parsed.ok && parsed.data.cover).toBeNull();
    expect(parsed.ok && parsed.data.photos.map((f) => f.name)).toEqual(["pool.jpg"]);
    expect(parsed.ok && parsed.data.remove).toEqual([UNIT_ID]);
    expect(parseUnitPhotos(new FormData())).toEqual({
      ok: true,
      data: { cover: null, photos: [], remove: [] },
    });
  });

  it("ignores an empty file input that arrives with a name (unit edit without new photos)", () => {
    const parsed = parseUnitPhotos(
      formWith({ coverImage: [unusedNamed()], images: [unusedNamed()] }),
    );
    expect(parsed).toEqual({ ok: true, data: { cover: null, photos: [], remove: [] } });
    expect(pickedFiles([unusedNamed(), unused(), photo("a.jpg")]).map((f) => f.name)).toEqual([
      "a.jpg",
    ]);
  });

  it("puts each broken rule on its field", () => {
    const parsed = parseUnitPhotos(
      formWith({
        coverImage: [photo("cover.svg", 10, "image/svg+xml")],
        images: [photo("big.jpg", PHOTO_MAX_BYTES + 1)],
        removeImages: ["1;drop"],
      }),
    );
    expect(parsed).toEqual({
      ok: false,
      errors: {
        coverImage: { code: "photo_type" },
        images: { code: "photo_size" },
        removeImages: { code: "invalid" },
      },
    });
  });

  it("keeps one save under 20 MB of photos", () => {
    const parsed = parseUnitPhotos(
      formWith({
        coverImage: [photo("cover.jpg", 5 * MB)],
        images: Array.from({ length: 4 }, (_, i) => photo(`${i}.jpg`, 4 * MB)),
      }),
    );
    expect(parsed).toEqual({ ok: false, errors: { images: { code: "photo_total" } } });
  });
});

describe("unitPhotosBody (PUT /business/unit/updateImages/:id)", () => {
  const input = (patch: Partial<UnitPhotosInput>): UnitPhotosInput => ({
    cover: null,
    photos: [],
    remove: [],
    ...patch,
  });

  it("maps the form to main-image, newImages[] and deleted_images[]", () => {
    const body = unitPhotosBody(
      input({
        cover: photo("cover.jpg"),
        photos: [photo("a.jpg"), photo("b.png")],
        remove: [UNIT_ID],
      }),
      true,
    );
    expect(entries(body)).toEqual([
      ["main-image", "cover.jpg"],
      ["newImages[]", "a.jpg"],
      ["newImages[]", "b.png"],
      ["deleted_images[]", UNIT_ID],
    ]);
  });

  it("makes the first new photo the cover of a unit without one", () => {
    const photos = [photo("a.jpg"), photo("b.jpg")];
    expect(entries(unitPhotosBody(input({ photos }), false))).toEqual([
      ["main-image", "a.jpg"],
      ["newImages[]", "b.jpg"],
    ]);
    // A unit that has a cover keeps it.
    expect(entries(unitPhotosBody(input({ photos }), true))).toEqual([
      ["newImages[]", "a.jpg"],
      ["newImages[]", "b.jpg"],
    ]);
  });

  it("sends nothing when no photo changes", () => {
    expect(unitPhotosBody(input({}), true)).toBeNull();
    expect(unitPhotosBody(input({}), false)).toBeNull();
    expect(entries(unitPhotosBody(input({ remove: [UNIT_ID] }), false))).toEqual([
      ["deleted_images[]", UNIT_ID],
    ]);
  });
});
