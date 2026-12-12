import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkValues,
  fieldErrorsOf,
  registerBody,
  registerErrorOf,
  valuesOf,
  type SignupValues,
} from "./provider-signup";
import { providerSignupAction } from "./provider-signup-actions";

const auth = vi.hoisted(() => ({
  requestPhoneCode: vi.fn(),
  startSession: vi.fn(),
}));
const post = vi.hoisted(() => vi.fn());

vi.mock("@withu/auth", async () => {
  const real = await vi.importActual<typeof import("@withu/auth")>("@withu/auth");
  return {
    ...auth,
    parseLogin: real.parseLogin,
    safeRedirectPath: (path: string | undefined, fallback: string) => path ?? fallback,
  };
});
vi.mock("./auth", () => ({ api: () => ({ POST: post }), sessionConfig: () => ({}) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

const CITY = "7d1f3c2e-0000-4000-8000-000000000001";
const filled: SignupValues = {
  fullName: "مصطفى حسن",
  establishment: "منتجع النور",
  phone: "0551234599",
  email: "owner@example.com",
  city: CITY,
  cr: "",
  channel: "sms",
};

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}
const formOf = (values: SignupValues, extra: Record<string, string> = {}) =>
  form({ locale: "ar", ...values, ...extra });

describe("provider sign-up checks", () => {
  it("reads and trims the fields; the channel is sms unless whatsapp", () => {
    expect(valuesOf(form({ fullName: "  Ali  ", channel: "whatsapp" }))).toEqual({
      fullName: "Ali",
      establishment: "",
      phone: "",
      email: "",
      city: "",
      cr: "",
      channel: "whatsapp",
    });
    expect(valuesOf(form({ channel: "email" })).channel).toBe("sms");
  });

  it("requires every field except the commercial registration number", () => {
    expect(checkValues(valuesOf(form({})))).toEqual({
      fullName: "required",
      establishment: "required",
      phone: "required",
      email: "required",
      city: "required",
    });
    expect(checkValues(filled)).toEqual({});
  });

  it("checks the email, the city and the lengths", () => {
    expect(
      checkValues({
        ...filled,
        email: "owner@",
        city: "riyadh",
        fullName: "x".repeat(256),
        cr: "1".repeat(256),
      }),
    ).toEqual({ email: "invalid", city: "invalid", fullName: "tooLong", cr: "tooLong" });
  });

  it("maps the fields to business/register (empty registration number left out)", () => {
    expect(registerBody(filled, "0000")).toEqual({
      phone: "0551234599",
      code: "0000",
      username: "مصطفى حسن",
      company_name: "منتجع النور",
      email: "owner@example.com",
      city_id: CITY,
    });
    expect(registerBody({ ...filled, cr: "1010" }, "0000")).toMatchObject({
      commercial_registration_no: "1010",
    });
  });

  it("reads the backend's 422 field errors and the other failures", () => {
    expect(
      fieldErrorsOf({
        errors: {
          email: ["taken"],
          commercial_registration_no: ["taken"],
          city_id: ["unknown"],
          other: ["x"],
        },
      }),
    ).toEqual({ email: "taken", cr: "taken", city: "invalid" });
    expect(fieldErrorsOf(null)).toEqual({});
    expect(registerErrorOf(401)).toBe("invalid_code");
    expect(registerErrorOf(409)).toBe("account_exists");
    expect(registerErrorOf(403)).toBe("deactivated");
    expect(registerErrorOf(429)).toBe("rate_limited");
    expect(registerErrorOf(500)).toBe("unavailable");
  });
});

describe("providerSignupAction", () => {
  beforeEach(() => vi.clearAllMocks());

  it("does not send a code while a required field is missing or wrong", async () => {
    const state = await providerSignupAction({}, formOf({ ...filled, email: "bad", city: "" }));
    expect(state).toMatchObject({
      error: "fields",
      fieldErrors: { email: "invalid", city: "required" },
    });
    expect(auth.requestPhoneCode).not.toHaveBeenCalled();
  });

  it("sends the code through business/login, then shows the code step", async () => {
    auth.requestPhoneCode.mockResolvedValue({ ok: true, data: { phone: "966551234599" } });
    const state = await providerSignupAction({}, formOf(filled, { intent: "send" }));
    expect(auth.requestPhoneCode).toHaveBeenCalledWith(expect.anything(), "business", {
      phone: "0551234599",
      type_message: "sms",
    });
    expect(state).toEqual({ step: "code", values: filled, sentTo: "966551234599", seq: 1 });
  });

  it("a phone the backend refuses is a phone field error", async () => {
    auth.requestPhoneCode.mockResolvedValue({ ok: false, code: "invalid_input", status: 400 });
    const state = await providerSignupAction({}, formOf(filled, { intent: "send" }));
    expect(state).toEqual({
      values: filled,
      fieldErrors: { phone: "invalid" },
      error: "fields",
      seq: 1,
    });
  });

  it("registers with the code and signs in as the business account", async () => {
    post.mockResolvedValue({
      data: { data: { id: "u1", access_token: "jwt", expires_in: 60 } },
      response: new Response(null, { status: 201 }),
    });
    const prev = { step: "code" as const, values: filled, sentTo: "966551234599" };
    await expect(
      providerSignupAction(prev, formOf(filled, { intent: "register", code: "0000" })),
    ).rejects.toThrow("redirect /ar/business");
    expect(post).toHaveBeenCalledWith("/api/v1/business/register", {
      body: registerBody(filled, "0000"),
    });
    expect(auth.startSession).toHaveBeenCalledWith(
      {},
      { actor: "business", accountId: "u1", accessToken: "jwt", expiresInMinutes: 60 },
    );

    await expect(
      providerSignupAction(
        prev,
        formOf(filled, { intent: "register", code: "0000", next: "/ar/business/terms" }),
      ),
    ).rejects.toThrow("redirect /ar/business/terms");
  });

  it("keeps the code step for a wrong code or a phone that already has an account", async () => {
    const prev = { step: "code" as const, values: filled, sentTo: "966551234599", seq: 1 };
    post.mockResolvedValue({ error: {}, response: new Response(null, { status: 409 }) });
    expect(
      await providerSignupAction(prev, formOf(filled, { intent: "register", code: "0000" })),
    ).toEqual({ ...prev, error: "account_exists", seq: 2 });
    post.mockResolvedValue({ error: {}, response: new Response(null, { status: 401 }) });
    expect(
      await providerSignupAction(prev, formOf(filled, { intent: "register", code: "1111" })),
    ).toEqual({ ...prev, error: "invalid_code", seq: 2 });
    expect(
      await providerSignupAction(prev, formOf(filled, { intent: "register", code: "12" })),
    ).toEqual({ ...prev, fieldErrors: { code: "required" }, seq: 2 });
  });

  it("goes back to the fields for a taken email; edit keeps what was typed", async () => {
    const prev = { step: "code" as const, values: filled, sentTo: "966551234599" };
    post.mockResolvedValue({
      error: { errors: { email: ["The email has already been taken."] } },
      response: new Response(null, { status: 422 }),
    });
    expect(
      await providerSignupAction(prev, formOf(filled, { intent: "register", code: "0000" })),
    ).toEqual({ values: filled, fieldErrors: { email: "taken" }, error: "fields", seq: 1 });
    expect(await providerSignupAction(prev, formOf(filled, { intent: "edit" }))).toEqual({
      values: filled,
      seq: 1,
    });
  });
});
