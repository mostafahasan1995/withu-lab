import { beforeEach, describe, expect, it, vi } from "vitest";
import { clock, codeOf, displayPhone, hasBusinessProfile } from "./business-auth";
import { businessAuthAction } from "./business-auth-actions";
import { providerSignupHref } from "./login-routes";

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
    errorCodeOf: real.errorCodeOf,
    safeRedirectPath: (path: string | undefined, fallback: string) =>
      path && path.startsWith("/") && !path.startsWith("//") ? path : fallback,
  };
});
vi.mock("./auth", () => ({ api: () => ({ POST: post }), sessionConfig: () => ({}) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}
const send = (phone: string, channel: string, extra: Record<string, string> = {}) =>
  form({ locale: "ar", intent: "send", phone, channel, ...extra });
const verify = (code: string, extra: Record<string, string> = {}) =>
  form({
    locale: "ar",
    intent: "verify",
    typed: "551234599",
    phone: "0551234599",
    sentTo: "966551234599",
    channel: "sms",
    ...Object.fromEntries([...code].map((d, i) => [`code_${i + 1}`, d])),
    ...extra,
  });
/** A `business/checkCode` answer: the account row plus the token. */
const loggedIn = (account: Record<string, unknown>) => ({
  data: { data: { id: "u1", access_token: "jwt", expires_in: 60, ...account } },
  response: new Response(null, { status: 202 }),
});
const bare = { phone: "966551234599", username: null, company_name: null, email: null };

describe("business flow helpers", () => {
  it("a profile is any sign-up field set (the backend's rule)", () => {
    expect(hasBusinessProfile(bare)).toBe(false);
    expect(hasBusinessProfile({ ...bare, username: "  " })).toBe(false);
    expect(hasBusinessProfile({ ...bare, company_name: "Al Noor" })).toBe(true);
    expect(hasBusinessProfile({ ...bare, city_id: "c1" })).toBe(true);
    expect(hasBusinessProfile({ ...bare, commercial_registration_no: "1010" })).toBe(true);
    expect(hasBusinessProfile(null)).toBe(false);
  });

  it("shows the phone, the countdown and reads the 4 boxes", () => {
    expect(displayPhone("966550610408")).toBe("+966 550610408");
    expect(displayPhone("0550610408")).toBe("0550610408");
    expect(clock(169)).toBe("02:49");
    expect(clock(180)).toBe("03:00");
    expect(clock(-3)).toBe("00:00");
    expect(codeOf(form({ code_1: "1", code_2: "٢", code_3: "3", code_4: "4" }))).toBe("1234");
    expect(codeOf(form({ code_1: "1", code_2: "x" }))).toBe("1");
  });

  it("the sign-up form keeps next", () => {
    expect(providerSignupHref("ar")).toBe("/ar/register/provider");
    expect(providerSignupHref("en", "/en/business/units")).toBe(
      "/en/register/provider?next=%2Fen%2Fbusiness%2Funits",
    );
  });
});

describe("businessAuthAction", () => {
  beforeEach(() => vi.clearAllMocks());

  it("checks the phone before anything is sent", async () => {
    expect(await businessAuthAction({}, send("", "sms"))).toEqual({
      typed: "",
      channel: "sms",
      error: "phoneRequired",
      seq: 1,
    });
    expect(await businessAuthAction({}, send("12345", "whatsapp"))).toMatchObject({
      typed: "12345",
      channel: "whatsapp",
      error: "phoneInvalid",
    });
    expect(auth.requestPhoneCode).not.toHaveBeenCalled();
  });

  it("sends the code by the pressed channel (type_message), then the code step", async () => {
    auth.requestPhoneCode.mockResolvedValue({ ok: true, data: { phone: "966551234599" } });
    const state = await businessAuthAction({}, send("551234599", "whatsapp"));
    expect(auth.requestPhoneCode).toHaveBeenCalledWith(expect.anything(), "business", {
      phone: "0551234599",
      type_message: "whatsapp",
    });
    expect(state).toMatchObject({
      step: "code",
      typed: "551234599",
      phone: "0551234599",
      sentTo: "966551234599",
      channel: "whatsapp",
      seq: 1,
    });
    expect(state.sentAt).toEqual(expect.any(Number));

    await businessAuthAction({}, send("0551234599", "anything"));
    expect(auth.requestPhoneCode).toHaveBeenLastCalledWith(expect.anything(), "business", {
      phone: "0551234599",
      type_message: "sms",
    });
  });

  it("a refused send says why; a too-early resend stays on the code step", async () => {
    auth.requestPhoneCode.mockResolvedValue({ ok: false, code: "invalid_input", status: 400 });
    expect(await businessAuthAction({}, send("551234599", "sms"))).toMatchObject({
      error: "phoneInvalid",
    });
    auth.requestPhoneCode.mockResolvedValue({ ok: false, code: "rate_limited", status: 429 });
    const codeStep = { step: "code" as const, phone: "0551234599", sentAt: 5, seq: 2 };
    expect(
      await businessAuthAction(
        codeStep,
        form({ locale: "ar", intent: "resend", typed: "551234599", channel: "sms" }),
      ),
    ).toEqual({ ...codeStep, error: "rate_limited", seq: 3 });
  });

  it("«تعديل» goes back to the phone, as typed", async () => {
    expect(
      await businessAuthAction(
        { step: "code", seq: 4 },
        form({ locale: "ar", intent: "edit", typed: "551234599", channel: "whatsapp" }),
      ),
    ).toEqual({ typed: "551234599", channel: "whatsapp", seq: 5 });
  });

  it("an incomplete or wrong code stays on the code step", async () => {
    const prev = { step: "code" as const, sentAt: 7, seq: 1 };
    expect(await businessAuthAction(prev, verify("12"))).toMatchObject({
      step: "code",
      phone: "0551234599",
      error: "codeRequired",
      sentAt: 7,
    });
    expect(post).not.toHaveBeenCalled();
    post.mockResolvedValue({ error: {}, response: new Response(null, { status: 401 }) });
    expect(await businessAuthAction(prev, verify("1111"))).toMatchObject({
      step: "code",
      error: "codeWrong",
      sentAt: 7,
      seq: 2,
    });
    expect(post).toHaveBeenCalledWith("/api/v1/business/checkCode", {
      body: { phone: "0551234599", code: "1111" },
    });
  });

  it("an account with a business profile signs in and opens the dashboard (or next)", async () => {
    post.mockResolvedValue(loggedIn({ ...bare, company_name: "Al Noor" }));
    await expect(businessAuthAction({}, verify("0000"))).rejects.toThrow("redirect /ar/business");
    expect(auth.startSession).toHaveBeenCalledWith(
      {},
      { actor: "business", accountId: "u1", accessToken: "jwt", expiresInMinutes: 60 },
    );
    await expect(
      businessAuthAction({}, verify("0000", { next: "/ar/business/terms" })),
    ).rejects.toThrow("redirect /ar/business/terms");
  });

  it("a new phone (no profile) signs in, then opens the sign-up form with next", async () => {
    post.mockResolvedValue(loggedIn(bare));
    await expect(businessAuthAction({}, verify("0000"))).rejects.toThrow(
      "redirect /ar/register/provider",
    );
    expect(auth.startSession).toHaveBeenCalledTimes(1);
    await expect(
      businessAuthAction({}, verify("0000", { next: "/ar/business/units" })),
    ).rejects.toThrow("redirect /ar/register/provider?next=%2Far%2Fbusiness%2Funits");
  });
});
