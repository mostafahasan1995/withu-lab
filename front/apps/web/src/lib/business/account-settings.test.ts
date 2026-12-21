import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addressValues,
  brandingProblem,
  checkAddress,
  maskedPhone,
  normalizeBusinessPhone,
  parseSecurityDialog,
  parseSettingsNotice,
  securityHref,
  toAccountProfile,
} from "./account-settings";
import {
  deactivateAccountAction,
  phoneChangeAction,
  saveBrandingAction,
  saveLocationAction,
  savePersonalAction,
} from "./account-settings-actions";

/** Fake backend: `METHOD path` -> `data`, or an HTTP status (with an error body). */
const backend = vi.hoisted(() => {
  const state = {
    routes: {} as Record<string, unknown>,
    errors: {} as Record<string, unknown>,
    calls: [] as { key: string; body?: unknown }[],
    ended: 0,
  };
  const answer = (key: string, body?: unknown) => {
    state.calls.push({ key, body });
    const hit = state.routes[key];
    if (hit === undefined || typeof hit === "number") {
      const status = typeof hit === "number" ? hit : 500;
      return {
        data: undefined,
        error: state.errors[key] ?? { success: false },
        response: { ok: false, status },
      };
    }
    return {
      data: { success: true, message: "ok", data: hit },
      error: undefined,
      response: { ok: true, status: 200 },
    };
  };
  const client = {
    GET: async (path: string) => answer(`GET ${path}`),
    POST: async (path: string, init: { body: unknown }) => answer(`POST ${path}`, init.body),
    DELETE: async (path: string) => answer(`DELETE ${path}`),
  };
  return { state, client, session: { current: null as null | { actor: string } } };
});

vi.mock("@withu/auth", () => ({
  readSession: async () =>
    backend.session.current && { ...backend.session.current, accessToken: "t" },
  endSession: async () => {
    backend.state.ended++;
  },
}));
vi.mock("@/lib/auth", () => ({ api: () => backend.client, sessionConfig: () => ({}) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const B = "/api/v1/business";
const user = {
  id: "u1",
  phone: "966551234567",
  email: "owner@example.com",
  national_address_country: "السعودية",
  national_address_neighborhood: "الورود",
  national_address_street: "الرياض، حي الورود",
  national_address_building_num: "12",
  national_address_postal_code: "12121",
  national_address_sub_number: "0550",
  logo: "images/Business/Logo/logo_1.png",
  seal: "images/Business/Seal/../x.png",
};

beforeEach(() => {
  backend.state.routes = { [`GET ${B}/profile`]: { user } };
  backend.state.errors = {};
  backend.state.calls = [];
  backend.state.ended = 0;
  backend.session.current = { actor: "business" };
});

function formOf(values: Record<string, string | File>): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries({ locale: "ar", ...values })) form.set(k, v);
  return form;
}

describe("account settings helpers", () => {
  it("maps the profile; only safe stored image paths become /media URLs", () => {
    expect(toAccountProfile({ user })).toEqual({
      phone: "966551234567",
      email: "owner@example.com",
      address: {
        country: "السعودية",
        neighborhood: "الورود",
        street: "الرياض، حي الورود",
        buildingNum: "12",
        postalCode: "12121",
        subNumber: "0550",
      },
      logo: "/media/images/Business/Logo/logo_1.png",
      seal: null,
      username: null,
      typeAccount: null,
      companyName: null,
      commercialRegistrationNo: null,
      taxNumber: null,
      about: null,
      identityType: null,
      identityResidence: null,
      image: null,
      city: null,
    });
    expect(toAccountProfile({ user: null })).toBeNull();
  });

  it("reads notices and dialogs, builds hrefs", () => {
    expect(parseSettingsNotice({ notice: "saved" })).toBe("saved");
    expect(parseSettingsNotice({ notice: "x" })).toBeNull();
    expect(parseSecurityDialog({ dialog: "deactivate" })).toBe("deactivate");
    expect(parseSecurityDialog({ dialog: "x" })).toBeNull();
    expect(securityHref({ dialog: "phone" })).toBe("/business/settings/security?dialog=phone");
    expect(securityHref()).toBe("/business/settings/security");
  });

  it("normalizes and masks phones", () => {
    expect(normalizeBusinessPhone("0551234567")).toBe("966551234567");
    expect(normalizeBusinessPhone("55 123 4567")).toBe("966551234567");
    expect(normalizeBusinessPhone("0612345678")).toBeNull();
    expect(maskedPhone("966551234567")).toBe("+966 ** *** 4567");
    expect(maskedPhone(null)).toBeNull();
  });

  it("checks the address: every field optional, each one sent", () => {
    expect(checkAddress({ country: " السعودية ", street: "" })).toEqual({
      ok: true,
      body: {
        national_address_country: "السعودية",
        national_address_neighborhood: "",
        national_address_street: "",
        national_address_building_num: "",
        national_address_postal_code: "",
        national_address_sub_number: "",
      },
    });
    expect(checkAddress({ street: "x".repeat(256) })).toEqual({
      ok: false,
      fieldErrors: { street: "too_long" },
    });
    // Building number exactly 4 digits, postal code exactly 5 (empty is fine).
    expect(checkAddress({ buildingNum: "12", postalCode: "1234a" })).toEqual({
      ok: false,
      fieldErrors: { buildingNum: "format", postalCode: "format" },
    });
    expect(checkAddress({ buildingNum: " 1234 ", postalCode: "12251" }).ok).toBe(true);
    expect(addressValues(toAccountProfile({ user })!.address).buildingNum).toBe("12");
  });

  it("accepts JPEG, PNG and WebP up to 5 MB", () => {
    expect(brandingProblem({ type: "image/png", size: 1000 })).toBeNull();
    expect(brandingProblem({ type: "image/svg+xml", size: 10 })).toBe("file_type");
    expect(brandingProblem({ type: "image/webp", size: 6 * 1024 * 1024 })).toBe("file_size");
  });
});

describe("phone change", () => {
  it("sends the code to the normalized new phone with the current phone", async () => {
    backend.state.routes[`POST ${B}/sendConfirmPhone`] = { new_phone: "966559876543" };
    const state = await phoneChangeAction({}, formOf({ intent: "send", phone: "0559876543" }));
    expect(state).toEqual({ step: "code", phone: "966559876543", typed: "0559876543", seq: 1 });
    expect(backend.state.calls.at(-1)).toEqual({
      key: `POST ${B}/sendConfirmPhone`,
      body: { current_phone: "966551234567", new_phone: "966559876543", type_message: "sms" },
    });
  });

  it("refuses an invalid or unchanged phone before the backend, and shows its message", async () => {
    expect((await phoneChangeAction({}, formOf({ intent: "send", phone: "123" }))).error).toBe(
      "phone",
    );
    expect(
      (await phoneChangeAction({}, formOf({ intent: "send", phone: "551234567" }))).error,
    ).toBe("same");
    backend.state.routes[`POST ${B}/sendConfirmPhone`] = 400;
    backend.state.errors[`POST ${B}/sendConfirmPhone`] = {
      success: false,
      message: "The new phone has already been taken.",
    };
    expect(await phoneChangeAction({}, formOf({ intent: "send", phone: "559876543" }))).toEqual({
      error: "backend",
      message: "The new phone has already been taken.",
      typed: "559876543",
      seq: 1,
    });
  });

  it("confirms the code and comes back with a notice; a wrong code stays on the step", async () => {
    const sent = { step: "code" as const, phone: "966559876543", seq: 1 };
    backend.state.routes[`POST ${B}/updatePhone`] = { phone: "966559876543" };
    await expect(
      phoneChangeAction(sent, formOf({ intent: "verify", code: "0000" })),
    ).rejects.toThrow("redirect /ar/business/settings/security?notice=phone_updated");
    expect(backend.state.calls.at(-1)?.body).toEqual({ confirmation_code: "0000" });
    backend.state.routes[`POST ${B}/updatePhone`] = 400;
    expect(await phoneChangeAction(sent, formOf({ intent: "verify", code: "1111" }))).toMatchObject(
      { step: "code", phone: "966559876543", error: "code", seq: 2 },
    );
    expect((await phoneChangeAction(sent, formOf({ intent: "verify", code: "12" }))).error).toBe(
      "code",
    );
  });
});

describe("deactivate", () => {
  it("stops the account, ends the web session and opens the login page", async () => {
    backend.state.routes[`DELETE ${B}/stopAccount`] = { id: "u1" };
    await expect(deactivateAccountAction(formOf({}))).rejects.toThrow("redirect /ar/login");
    expect(backend.state.ended).toBe(1);
  });

  it("keeps the session when the backend fails", async () => {
    backend.state.routes[`DELETE ${B}/stopAccount`] = 500;
    await expect(deactivateAccountAction(formOf({}))).rejects.toThrow(
      "redirect /ar/business/settings/security?notice=deactivate_failed",
    );
    expect(backend.state.ended).toBe(0);
  });
});

describe("location and branding saves", () => {
  it("saves the national address as JSON", async () => {
    backend.state.routes[`POST ${B}/updateProfileBusiness`] = { id: "u1" };
    await expect(
      saveLocationAction({}, formOf({ country: "السعودية", postalCode: "12345" })),
    ).rejects.toThrow("redirect /ar/business/settings/location?notice=saved");
    expect(backend.state.calls.at(-1)?.body).toMatchObject({
      national_address_country: "السعودية",
      national_address_postal_code: "12345",
      national_address_street: "",
    });
  });

  it("uploads the picked images as multipart and refuses other files", async () => {
    backend.state.routes[`POST ${B}/updateProfileBusiness`] = { id: "u1" };
    const png = new File([new Uint8Array([1, 2, 3])], "seal.png", { type: "image/png" });
    await expect(saveBrandingAction({}, formOf({ seal: png }))).rejects.toThrow(
      "redirect /ar/business/settings/branding?notice=saved",
    );
    const body = backend.state.calls.at(-1)?.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect((body.get("seal") as File).name).toBe("seal.png");
    expect(body.has("logo")).toBe(false);

    const svg = new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" });
    expect(await saveBrandingAction({}, formOf({ logo: svg }))).toEqual({
      error: "invalid",
      fieldErrors: { logo: "file_type" },
      seq: 1,
    });
    expect(await saveBrandingAction({}, formOf({}))).toEqual({ error: "empty", seq: 1 });
  });
});

describe("personal information save", () => {
  const filled = {
    username: "محمد احمد",
    email: "owner@example.com",
    identityType: "identity",
    identityResidence: "10654666666",
    typeAccount: "company",
    companyName: "منتجع أريج",
    commercialRegistrationNo: "4030666666",
    taxNumber: "3125478654125473",
    about: "نبذة عن المنشأة",
  };

  it("saves the fields as JSON when no avatar is picked", async () => {
    backend.state.routes[`POST ${B}/updateProfileBusiness`] = { id: "u1" };
    await expect(savePersonalAction({}, formOf(filled))).rejects.toThrow(
      "redirect /ar/business/settings/personal?notice=saved",
    );
    const call = backend.state.calls.at(-1);
    expect(call?.key).toBe(`POST ${B}/updateProfileBusiness`);
    // Plain JSON body (not FormData), with the fields mapped to the backend's snake_case names.
    expect(call?.body).not.toBeInstanceOf(FormData);
    expect(call?.body).toEqual({
      username: "محمد احمد",
      email: "owner@example.com",
      identity_type: "identity",
      identity_residence: "10654666666",
      type_account: "company",
      company_name: "منتجع أريج",
      commercial_registration_no: "4030666666",
      tax_number: "3125478654125473",
      about: "نبذة عن المنشأة",
    });
  });

  it("ignores an unset file input (0 bytes, even with a name) and saves as JSON", async () => {
    backend.state.routes[`POST ${B}/updateProfileBusiness`] = { id: "u1" };
    // Browsers submit an unset <input type=file> as a 0-byte File that often carries a filename.
    const empty = new File([], "unset.bin", { type: "application/octet-stream" });
    await expect(savePersonalAction({}, formOf({ ...filled, image: empty }))).rejects.toThrow(
      "redirect /ar/business/settings/personal?notice=saved",
    );
    const call = backend.state.calls.at(-1);
    expect(call?.body).not.toBeInstanceOf(FormData);
    expect(call?.body).toMatchObject({ company_name: "منتجع أريج" });
  });

  it("sends multipart with the image when an avatar is picked", async () => {
    backend.state.routes[`POST ${B}/updateProfileBusiness`] = { id: "u1" };
    const png = new File([new Uint8Array([1, 2, 3])], "me.png", { type: "image/png" });
    await expect(savePersonalAction({}, formOf({ ...filled, image: png }))).rejects.toThrow(
      "redirect /ar/business/settings/personal?notice=saved",
    );
    const body = backend.state.calls.at(-1)?.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect((body.get("image") as File).name).toBe("me.png");
    expect(body.get("company_name")).toBe("منتجع أريج");
    expect(body.get("type_account")).toBe("company");
  });

  it("coerces the selects and rejects a bad email before calling the backend", async () => {
    expect(await savePersonalAction({}, formOf({ ...filled, email: "not-an-email" }))).toEqual({
      error: "invalid",
      fieldErrors: { email: "email" },
      values: expect.objectContaining({ email: "not-an-email" }),
      seq: 1,
    });
    // A bogus select value falls back to the first allowed value.
    backend.state.routes[`POST ${B}/updateProfileBusiness`] = { id: "u1" };
    await expect(
      savePersonalAction({}, formOf({ ...filled, identityType: "x", typeAccount: "y" })),
    ).rejects.toThrow("redirect /ar/business/settings/personal?notice=saved");
    expect(backend.state.calls.at(-1)?.body).toMatchObject({
      identity_type: "identity",
      type_account: "business",
    });
  });
});
