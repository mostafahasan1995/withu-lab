import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  backendLookups,
  backendPropertiesPage,
  backendProperty,
  backendUnitDetails,
  formOf,
  PROPERTY_ID,
  UNIT_ID,
  validProperty,
  validUnit,
} from "@/test/business-properties";
import { noPropertyFilters } from "./properties";
import { savePropertyAction, saveUnitAction } from "./properties-actions";
import {
  getCityNames,
  getProperties,
  getProperty,
  getUnit,
  getUnitLookups,
} from "./properties-data";

/**
 * Fake backend: `path?query` -> the envelope's `data`, or an HTTP status (with an optional
 * error body) for an error. Writes are recorded with their JSON body.
 */
const backend = vi.hoisted(() => {
  type Answer = unknown;
  const state = {
    routes: {} as Record<string, Answer>,
    writes: {} as Record<string, { status: number; body?: unknown } | { data: unknown }>,
    calls: [] as string[],
    sent: [] as { method: string; path: string; body: unknown }[],
  };
  const ok = (data: unknown) => ({
    data: { success: true, message: "ok", data },
    error: undefined,
    response: { ok: true, status: 200 },
  });
  const failed = (status: number, body: unknown = { success: false }) => ({
    data: undefined,
    error: body,
    response: { ok: false, status },
  });
  const write = (method: string) => async (path: string, init: { body: unknown }) => {
    state.sent.push({ method, path, body: init.body });
    const hit = state.writes[`${method} ${path}`];
    if (!hit) return failed(500);
    return "data" in hit ? ok(hit.data) : failed(hit.status, hit.body);
  };
  const client = {
    GET: async (path: string, init: { querySerializer: () => string }) => {
      const query = init.querySerializer();
      const key = query ? `${path}?${query}` : path;
      state.calls.push(key);
      const hit = state.routes[key];
      if (hit === undefined || typeof hit === "number") {
        return { data: { success: false }, response: { ok: false, status: hit ?? 500 } };
      }
      return { data: { success: true, message: "ok", data: hit }, response: { ok: true } };
    },
    POST: write("POST"),
    PUT: write("PUT"),
  };
  return { state, client, session: { current: null as null | { actor: string } } };
});

// The real modules need a Next.js request (cookies, env).
vi.mock("@withu/auth", () => ({
  readSession: async () =>
    backend.session.current && { ...backend.session.current, accessToken: "t" },
}));
vi.mock("@/lib/auth", () => ({ api: () => backend.client, sessionConfig: () => ({}) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

const P = "/api/v1/business/property";

beforeEach(() => {
  backend.state.routes = {};
  backend.state.writes = {};
  backend.state.calls = [];
  backend.state.sent = [];
  backend.session.current = { actor: "business" };
});

describe("reading properties and units", () => {
  it("lists the owner's properties with the filters forwarded", async () => {
    backend.state.routes[`${P}?page=2&per_page=10&search=Areej&status=wait`] = {
      ...backendPropertiesPage,
      current_page: 2,
      last_page: 3,
      total: 21,
    };
    const list = await getProperties("ar", { search: "Areej", status: "wait", page: 2 });
    expect(list).toMatchObject({ state: "ok", total: 21, page: 2, lastPage: 3, perPage: 10 });
    if (list.state !== "ok") return;
    expect(list.rows[0]?.units).toHaveLength(2);
  });

  it("shows the error state when the list cannot be read, and never calls without a session", async () => {
    expect(await getProperties("ar", noPropertyFilters)).toEqual({ state: "error" });
    backend.session.current = { actor: "ordinary" };
    backend.state.calls = [];
    expect(await getProperties("ar", noPropertyFilters)).toEqual({ state: "error" });
    expect(await getUnitLookups("ar")).toBeNull();
    expect(backend.state.calls).toEqual([]);
  });

  it("opens a property: 404 is not found, a bad id never reaches the backend", async () => {
    backend.state.routes[`${P}/show/${PROPERTY_ID}`] = backendProperty;
    expect(await getProperty("ar", PROPERTY_ID)).toMatchObject({
      state: "ok",
      property: { id: PROPERTY_ID, name: "منتجع أريج" },
    });
    backend.state.routes[`${P}/show/${PROPERTY_ID}`] = 404;
    expect(await getProperty("ar", PROPERTY_ID)).toEqual({ state: "not_found" });
    backend.state.routes[`${P}/show/${PROPERTY_ID}`] = 503;
    expect(await getProperty("ar", PROPERTY_ID)).toEqual({ state: "error" });
    backend.state.calls = [];
    expect(await getProperty("ar", "../admin")).toEqual({ state: "not_found" });
    expect(backend.state.calls).toEqual([]);
  });

  it("opens a unit: the backend's 400 (not the owner's) is not found", async () => {
    const path = `/api/v1/business/unit/show/${UNIT_ID}`;
    backend.state.routes[path] = backendUnitDetails;
    expect(await getUnit("ar", UNIT_ID)).toMatchObject({ state: "ok", unit: { price: 650 } });
    backend.state.routes[path] = 400;
    expect(await getUnit("ar", UNIT_ID)).toEqual({ state: "not_found" });
    backend.state.routes[path] = 500;
    expect(await getUnit("ar", UNIT_ID)).toEqual({ state: "error" });
  });

  it("reads the form lookups and the city suggestions", async () => {
    backend.state.routes["/api/v1/business/allFeatures"] = backendLookups;
    expect((await getUnitLookups("ar"))?.amenities).toHaveLength(3);
    expect(await getCityNames("ar")).toEqual([]);
    backend.state.routes["/api/v1/business/translatedConfig"] = { cities: [{ name: "جدة" }] };
    expect(await getCityNames("ar")).toEqual(["جدة"]);
  });
});

describe("savePropertyAction", () => {
  it("creates a complete property and goes back to the list", async () => {
    backend.state.writes[`POST ${P}/add`] = { data: { property: { id: PROPERTY_ID } } };
    await expect(
      savePropertyAction({}, formOf({ ...validProperty, locale: "ar" })),
    ).rejects.toThrow("redirect /ar/business/properties?saved=property_created");
    expect(backend.state.sent).toEqual([
      {
        method: "POST",
        path: `${P}/add`,
        body: expect.objectContaining({
          num_step: 1,
          nameProperty: "منتجع النخبة",
          is_complete_property: 1,
          location: expect.objectContaining({ city: "جدة", lat: "21.54" }),
        }),
      },
    ]);
  });

  it("updates the owner's property", async () => {
    backend.state.writes[`PUT ${P}/update/${PROPERTY_ID}`] = { data: { property: {} } };
    await expect(
      savePropertyAction(
        {},
        formOf({
          ...validProperty,
          name: "منتجع أريج الجديد",
          locale: "en",
          propertyId: PROPERTY_ID,
        }),
      ),
    ).rejects.toThrow("redirect /en/business/properties?saved=property_updated");
    expect(backend.state.sent[0]).toMatchObject({
      method: "PUT",
      body: { nameProperty: "منتجع أريج الجديد" },
    });
  });

  it("answers field errors without calling the backend", async () => {
    const state = await savePropertyAction({ seq: 4 }, formOf({ ...validProperty, city: "" }));
    expect(state).toMatchObject({
      error: "invalid",
      fieldErrors: { city: { code: "required" } },
      seq: 5,
    });
    expect(backend.state.sent).toEqual([]);
  });

  it("shows the backend's message and keeps the typed values", async () => {
    backend.state.writes[`POST ${P}/add`] = {
      status: 400,
      body: { success: false, message: "The num step field is required." },
    };
    const state = await savePropertyAction({}, formOf({ ...validProperty, locale: "ar" }));
    expect(state).toMatchObject({
      error: "backend",
      message: "The num step field is required.",
      values: { name: "منتجع النخبة", city: "جدة" },
      seq: 1,
    });
  });

  it("does not write without a business session", async () => {
    backend.session.current = null;
    const state = await savePropertyAction({}, formOf({ ...validProperty, locale: "ar" }));
    expect(state.error).toBe("session");
    expect(backend.state.sent).toEqual([]);
  });
});

describe("saveUnitAction", () => {
  const fields = { ...validUnit, locale: "ar", propertyId: PROPERTY_ID };
  // The property with every unit: the unit number is checked against the others (QA B8).
  beforeEach(() => {
    backend.state.routes[`${P}/show/${PROPERTY_ID}`] = backendProperty;
  });

  it("adds a unit to the owner's own property only", async () => {
    backend.state.routes[`${P}/show/${PROPERTY_ID}`] = backendProperty;
    backend.state.writes[`POST ${P}/add`] = { data: { unit_id: UNIT_ID } };
    await expect(saveUnitAction({}, formOf(fields))).rejects.toThrow(
      "redirect /ar/business/properties?saved=unit_created",
    );
    expect(backend.state.calls).toEqual([`${P}/show/${PROPERTY_ID}`]);
    expect(backend.state.sent[0]).toMatchObject({
      method: "POST",
      path: `${P}/add`,
      body: { property_id: PROPERTY_ID, nameUnit: "شاليه البحر", is_complete_unit: 1, price: 750 },
    });

    backend.state.sent = [];
    backend.state.routes[`${P}/show/${PROPERTY_ID}`] = 404;
    expect(await saveUnitAction({}, formOf(fields))).toMatchObject({ error: "not_found" });
    expect(backend.state.sent).toEqual([]);
  });

  it("updates a unit's data, price, amenities and rooms in one call", async () => {
    backend.state.writes[`PUT ${P}/updatePropertyUnit`] = { data: { unit: {} } };
    await expect(saveUnitAction({}, formOf({ ...fields, unitId: UNIT_ID }))).rejects.toThrow(
      "redirect /ar/business/properties?saved=unit_updated",
    );
    expect(backend.state.sent[0]).toMatchObject({
      method: "PUT",
      body: { unit_id: UNIT_ID, title: "شاليه البحر", price: 750, type: "day" },
    });
  });

  it("puts 422 field errors next to their fields and keeps the checked amenities", async () => {
    backend.state.writes[`PUT ${P}/updatePropertyUnit`] = {
      status: 422,
      body: { message: "x", errors: { price: ["The price must be an integer."] } },
    };
    const state = await saveUnitAction({}, formOf({ ...fields, unitId: UNIT_ID }));
    expect(state).toMatchObject({
      error: "backend",
      fieldErrors: { price: { text: "The price must be an integer." } },
      values: { title: "شاليه البحر", features: validUnit.features },
    });
  });

  it("refuses a unit number another unit of the property has, next to the field", async () => {
    for (const unitNumber of ["101", " b-2 "]) {
      const state = await saveUnitAction({}, formOf({ ...fields, unitNumber }));
      expect(state).toMatchObject({
        error: "invalid",
        fieldErrors: { unitNumber: { code: "unit_number_taken" } },
        values: { unitNumber },
      });
    }
    expect(backend.state.sent).toEqual([]);
    // A unit keeps its own number.
    backend.state.writes[`PUT ${P}/updatePropertyUnit`] = { data: { unit: {} } };
    await expect(
      saveUnitAction({}, formOf({ ...fields, unitId: UNIT_ID, unitNumber: "101" })),
    ).rejects.toThrow("redirect /ar/business/properties?saved=unit_updated");
    expect(backend.state.sent[0]).toMatchObject({ body: { unit_id: UNIT_ID, num_unit: "101" } });
  });

  it("rejects ids that are not uuids before calling the backend", async () => {
    const state = await saveUnitAction({}, formOf({ ...fields, unitId: "1;drop" }));
    expect(state.error).toBe("not_found");
    expect(backend.state.sent).toEqual([]);
    expect(backend.state.calls).toEqual([]);
  });
});

describe("saveUnitAction with photos", () => {
  const fields = { ...validUnit, locale: "ar", propertyId: PROPERTY_ID };
  beforeEach(() => {
    backend.state.routes[`${P}/show/${PROPERTY_ID}`] = backendProperty;
  });
  const U = "/api/v1/business/unit";
  const IMAGE_ID = "7d2b5c1e-0000-4000-8000-000000000031";
  const jpeg = (name: string, size = 2000) =>
    new File([new Uint8Array(size)], name, { type: "image/jpeg" });
  const routesOf = () => backend.state.sent.map((s) => `${s.method} ${s.path}`);
  const keysOf = (body: unknown) => [...(body as FormData).keys()];

  it("saves the unit's data, then its photos as multipart", async () => {
    backend.state.writes[`PUT ${P}/updatePropertyUnit`] = { data: { unit: {} } };
    backend.state.writes[`PUT ${U}/updateImages/${UNIT_ID}`] = { data: {} };
    const form = formOf({ ...fields, unitId: UNIT_ID, hasCover: "1", removeImages: [IMAGE_ID] });
    form.append("coverImage", new File([], "")); // the cover input was not used
    form.append("images", jpeg("pool.jpg"));

    await expect(saveUnitAction({}, form)).rejects.toThrow(
      "redirect /ar/business/properties?saved=unit_updated",
    );
    expect(routesOf()).toEqual([`PUT ${P}/updatePropertyUnit`, `PUT ${U}/updateImages/${UNIT_ID}`]);
    const body = backend.state.sent[1]!.body;
    expect(body).toBeInstanceOf(FormData);
    expect(keysOf(body)).toEqual(["newImages[]", "deleted_images[]"]);
    expect(((body as FormData).get("newImages[]") as File).name).toBe("pool.jpg");
    expect((body as FormData).get("deleted_images[]")).toBe(IMAGE_ID);
  });

  it("adds a unit, then uploads its photos with the first one as the cover", async () => {
    backend.state.routes[`${P}/show/${PROPERTY_ID}`] = backendProperty;
    backend.state.writes[`POST ${P}/add`] = { data: { unit_id: UNIT_ID } };
    backend.state.writes[`PUT ${U}/updateImages/${UNIT_ID}`] = { data: {} };
    const form = formOf(fields);
    form.append("images", jpeg("a.jpg"));
    form.append("images", jpeg("b.jpg"));

    await expect(saveUnitAction({}, form)).rejects.toThrow(
      "redirect /ar/business/properties?saved=unit_created",
    );
    expect(routesOf()).toEqual([`POST ${P}/add`, `PUT ${U}/updateImages/${UNIT_ID}`]);
    expect(keysOf(backend.state.sent[1]!.body)).toEqual(["main-image", "newImages[]"]);
  });

  it("checks the photos before anything is sent, with the other field errors", async () => {
    const form = formOf({ ...fields, unitId: UNIT_ID, price: "", removeImages: [IMAGE_ID] });
    form.append("images", new File(["<svg/>"], "x.svg", { type: "image/svg+xml" }));

    const state = await saveUnitAction({}, form);
    expect(state).toMatchObject({
      error: "invalid",
      fieldErrors: { price: { code: "required" }, images: { code: "photo_type" } },
      values: { removeImages: [IMAGE_ID], features: validUnit.features },
    });
    expect(backend.state.sent).toEqual([]);
  });

  it("shows the backend's photo error under the photo field (the data is saved)", async () => {
    backend.state.writes[`PUT ${P}/updatePropertyUnit`] = { data: { unit: {} } };
    backend.state.writes[`PUT ${U}/updateImages/${UNIT_ID}`] = {
      status: 400,
      body: { success: false, message: "The new images.0 must be an image." },
    };
    const form = formOf({ ...fields, unitId: UNIT_ID, hasCover: "1" });
    form.append("images", jpeg("pool.jpg"));

    expect(await saveUnitAction({ seq: 2 }, form)).toMatchObject({
      error: "photos",
      fieldErrors: { images: { text: "The new images.0 must be an image." } },
      values: { title: "شاليه البحر" },
      seq: 3,
    });

    backend.state.writes[`PUT ${U}/updateImages/${UNIT_ID}`] = {
      status: 422,
      body: { message: "x", errors: { "main-image": ["The main-image must be an image."] } },
    };
    expect(await saveUnitAction({}, form)).toMatchObject({
      error: "photos",
      fieldErrors: { coverImage: { text: "The main-image must be an image." } },
    });
  });

  it("opens the new unit's edit page when only its photos failed", async () => {
    backend.state.routes[`${P}/show/${PROPERTY_ID}`] = backendProperty;
    backend.state.writes[`POST ${P}/add`] = { data: { unit_id: UNIT_ID } };
    const form = formOf(fields);
    form.append("coverImage", jpeg("cover.jpg"));

    await expect(saveUnitAction({}, form)).rejects.toThrow(
      `redirect /ar/business/properties/${PROPERTY_ID}/units/${UNIT_ID}/edit?photos=failed`,
    );
    expect(routesOf()).toEqual([`POST ${P}/add`, `PUT ${U}/updateImages/${UNIT_ID}`]);
  });
});
