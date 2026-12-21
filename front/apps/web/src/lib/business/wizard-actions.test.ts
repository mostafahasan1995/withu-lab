import { beforeEach, describe, expect, it, vi } from "vitest";
import { backendProperty, CATEGORY_ID, PROPERTY_ID, UNIT_ID } from "@/test/business-properties";
import { emptyDraft, WIZARD_STEPS, type WizardDraft } from "./wizard";
import { submitWizardAction, uploadWizardVideoAction } from "./wizard-actions";

/** Fake backend: writes answer from `writes` and are recorded with their body. */
const backend = vi.hoisted(() => {
  const state = {
    writes: {} as Record<string, { status: number; body?: unknown } | { data: unknown }>,
    routes: {} as Record<string, unknown>,
    sent: [] as { method: string; path: string; body: unknown }[],
  };
  const write = (method: string) => async (path: string, init: { body: unknown }) => {
    state.sent.push({ method, path, body: init.body });
    const hit = state.writes[`${method} ${path}`];
    if (!hit) return { data: undefined, error: {}, response: { ok: false, status: 500 } };
    return "data" in hit
      ? {
          data: { success: true, message: "ok", data: hit.data },
          error: undefined,
          response: { ok: true, status: 200 },
        }
      : { data: undefined, error: hit.body, response: { ok: false, status: hit.status } };
  };
  const client = {
    GET: async (path: string) => {
      const hit = state.routes[path];
      return hit === undefined
        ? { data: { success: false }, response: { ok: false, status: 500 } }
        : { data: { success: true, message: "ok", data: hit }, response: { ok: true } };
    },
    POST: write("POST"),
    PUT: write("PUT"),
  };
  return { state, client, session: { current: null as null | { actor: string } } };
});

vi.mock("@withu/auth", () => ({
  readSession: async () =>
    backend.session.current && { ...backend.session.current, accessToken: "t" },
}));
vi.mock("@/lib/auth", () => ({ api: () => backend.client, sessionConfig: () => ({}) }));

const P = "/api/v1/business/property";
const U = "/api/v1/business/unit";
const NEW_PROPERTY_ID = "7d0bf4bd-fba0-41cc-9b2e-378f8cc70805";

const photo = (name: string) => new File([new Uint8Array(64)], name, { type: "image/jpeg" });

function draft(patch: Partial<WizardDraft> = {}): WizardDraft {
  return {
    ...emptyDraft(),
    mode: "property",
    furnishing: "furnished",
    categoryId: CATEGORY_ID,
    guests: 2,
    title: "شقة العليا",
    unitNumber: "12",
    city: "الرياض",
    reservationType: "auto",
    dailyPrice: "150",
    checkIn: "15:00",
    checkOut: "12:00",
    step: 18,
    ...patch,
  };
}

function formOf(d: WizardDraft, gallery = 5): FormData {
  const form = new FormData();
  form.set("locale", "ar");
  form.set("draft", JSON.stringify(d));
  form.append("coverImage", photo("cover.jpg"));
  for (let i = 0; i < gallery; i += 1) form.append("images", photo(`p${i}.jpg`));
  return form;
}

beforeEach(() => {
  backend.state.writes = {};
  backend.state.routes = {};
  backend.state.sent = [];
  backend.session.current = { actor: "business" };
});

describe("submitWizardAction", () => {
  it("creates the property and unit in one call, then uploads the photos", async () => {
    backend.state.writes[`POST ${P}/add`] = {
      data: { property: { id: NEW_PROPERTY_ID }, unit_id: UNIT_ID },
    };
    backend.state.writes[`PUT ${U}/updateImages/${UNIT_ID}`] = { data: {} };

    const result = await submitWizardAction(formOf(draft()));

    expect(result).toEqual({
      ok: true,
      href: "/business/properties?saved=unit_created",
      unitId: UNIT_ID,
    });
    const [add, images] = backend.state.sent;
    expect(add?.path).toBe(`${P}/add`);
    expect(add?.body).toMatchObject({
      nameProperty: "شقة العليا",
      nameUnit: "شقة العليا",
      is_complete_property: 1,
      is_complete_unit: 1,
      unit_category_id: CATEGORY_ID,
      num_person_guest: 2,
      furnished: 1,
      price: 150,
      type: "day",
      reservation_type: "auto",
      location: { city: "الرياض" },
    });
    const body = images?.body as FormData;
    expect((body.get("main-image") as File).name).toBe("cover.jpg");
    expect(body.getAll("newImages[]")).toHaveLength(5);
  });

  it("adds a unit to an existing property", async () => {
    backend.state.routes[`${P}/show/${PROPERTY_ID}`] = backendProperty;
    backend.state.writes[`POST ${P}/add`] = { data: { unit_id: UNIT_ID } };
    backend.state.writes[`PUT ${U}/updateImages/${UNIT_ID}`] = { data: {} };
    const result = await submitWizardAction(
      formOf(draft({ mode: "unit", propertyId: PROPERTY_ID, city: "" })),
    );
    expect(result.ok).toBe(true);
    expect(backend.state.sent[0]?.body).toMatchObject({ property_id: PROPERTY_ID });
    expect(backend.state.sent[0]?.body).not.toHaveProperty("location");
    expect(backend.state.sent[0]?.body).toMatchObject({
      num_unit: "12",
      access_time: "15:00",
      leaving_time: "12:00",
    });
  });

  it("stops at step 2 when another unit of the property has the number (QA B8)", async () => {
    backend.state.routes[`${P}/show/${PROPERTY_ID}`] = backendProperty;
    const result = await submitWizardAction(
      formOf(draft({ mode: "unit", propertyId: PROPERTY_ID, city: "", unitNumber: "101" })),
    );
    expect(result).toEqual({
      ok: false,
      error: "invalid",
      step: WIZARD_STEPS.indexOf("classification") + 1,
      fields: { unitNumber: "taken" },
    });
    expect(backend.state.sent).toHaveLength(0);
  });

  it("checks the draft and the photos before calling the backend", async () => {
    expect(await submitWizardAction(formOf(draft(), 4))).toEqual({
      ok: false,
      error: "invalid",
      step: WIZARD_STEPS.indexOf("photos") + 1,
    });
    expect(await submitWizardAction(formOf(draft({ title: "" })))).toEqual({
      ok: false,
      error: "invalid",
      step: WIZARD_STEPS.indexOf("title") + 1,
    });
    const broken = formOf(draft());
    broken.set("draft", "{");
    expect(await submitWizardAction(broken)).toEqual({ ok: false, error: "invalid" });
    expect(backend.state.sent).toHaveLength(0);
  });

  it("needs a business session", async () => {
    backend.session.current = null;
    expect(await submitWizardAction(formOf(draft()))).toEqual({ ok: false, error: "session" });
    expect(backend.state.sent).toHaveLength(0);
  });

  it("answers backend errors with their text and step", async () => {
    backend.state.writes[`POST ${P}/add`] = {
      status: 422,
      body: { errors: { "location.city": ["المدينة مطلوبة"] } },
    };
    expect(await submitWizardAction(formOf(draft()))).toEqual({
      ok: false,
      error: "backend",
      message: "المدينة مطلوبة",
      step: WIZARD_STEPS.indexOf("address") + 1,
    });
  });

  it("opens the unit's edit page when the unit was saved but not its photos", async () => {
    backend.state.writes[`POST ${P}/add`] = {
      data: { property: { id: NEW_PROPERTY_ID }, unit_id: UNIT_ID },
    };
    backend.state.writes[`PUT ${U}/updateImages/${UNIT_ID}`] = { status: 400, body: {} };
    expect(await submitWizardAction(formOf(draft()))).toEqual({
      ok: true,
      href: `/business/properties/${NEW_PROPERTY_ID}/units/${UNIT_ID}/edit?photos=failed`,
      unitId: UNIT_ID,
    });
  });
});

describe("uploadWizardVideoAction", () => {
  const formWith = (file: File, unitId = UNIT_ID) => {
    const form = new FormData();
    form.set("locale", "ar");
    form.set("unitId", unitId);
    form.append("video", file);
    return form;
  };

  it("sends the video as new_video of the photos route", async () => {
    backend.state.writes[`PUT ${U}/updateImages/${UNIT_ID}`] = { data: {} };
    const video = new File([new Uint8Array(10)], "tour.mp4", { type: "video/mp4" });
    expect(await uploadWizardVideoAction(formWith(video))).toEqual({ ok: true });
    expect(((backend.state.sent[0]?.body as FormData).get("new_video") as File).name).toBe(
      "tour.mp4",
    );
  });

  it("refuses other files and bad ids", async () => {
    const text = new File(["x"], "a.txt", { type: "text/plain" });
    expect(await uploadWizardVideoAction(formWith(text))).toEqual({ ok: false });
    const video = new File(["x"], "a.mp4", { type: "video/mp4" });
    expect(await uploadWizardVideoAction(formWith(video, "nope"))).toEqual({ ok: false });
    expect(backend.state.sent).toHaveLength(0);
  });
});
