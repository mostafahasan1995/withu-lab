import { beforeEach, describe, expect, it, vi } from "vitest";
import { loginAction, type LoginState } from "./auth-actions";

const auth = vi.hoisted(() => ({
  requestPhoneCode: vi.fn(),
  checkPhoneCode: vi.fn(),
  ordinaryEmailLogin: vi.fn(),
  startSession: vi.fn(),
}));

// The real modules need a Next.js request (cookies, env).
vi.mock("@withu/auth", () => ({
  ...auth,
  backendLogout: vi.fn(),
  endSession: vi.fn(),
  readSession: vi.fn(),
  safeRedirectPath: (path: string | undefined, fallback: string) => path ?? fallback,
}));
vi.mock("./auth", () => ({ api: () => ({}), sessionConfig: () => ({}) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

const typed = "0551234599";
const normalised = "966551234599";
const send = { locale: "ar", intent: "send", actor: "business", channel: "sms", phone: typed };
const codeSent: LoginState = {
  step: "code",
  actor: "business",
  channel: "sms",
  phone: typed,
  sentTo: normalised,
  sentAt: expect.any(Number) as unknown as number,
};

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

describe("loginAction phone login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("business sends the phone as 05… (what business/login takes) and shows the normalised one", async () => {
    auth.requestPhoneCode.mockResolvedValue({ ok: true, data: { phone: normalised } });
    for (const phone of [typed, "551234599", normalised, `+${normalised}`, "٠٥٥١٢٣٤٥٩٩"]) {
      const state = await loginAction({}, form({ ...send, phone }));
      expect(auth.requestPhoneCode).toHaveBeenLastCalledWith(expect.anything(), "business", {
        phone: typed,
        type_message: "sms",
      });
      expect(state).toEqual(codeSent);
    }
  });

  it("users send the phone as 9665…, the form the app and the backend use", async () => {
    auth.requestPhoneCode.mockResolvedValue({ ok: true, data: { phone: normalised } });
    const state = await loginAction({}, form({ ...send, actor: "ordinary", phone: "0551234599" }));
    expect(auth.requestPhoneCode).toHaveBeenCalledWith(expect.anything(), "ordinary", {
      phone: normalised,
      type_message: "sms",
    });
    expect(state).toEqual({ ...codeSent, actor: "ordinary", phone: normalised });
  });

  it("refuses an empty or non-Saudi phone before calling the backend (one message per case)", async () => {
    const empty = await loginAction({}, form({ ...send, phone: "" }));
    expect(empty).toEqual({ actor: "business", channel: "sms", fields: { phone: "required" } });
    for (const phone of ["0412345678", "abcde", "05123", "0512345678901"]) {
      const state = await loginAction({}, form({ ...send, actor: "ordinary", phone }));
      expect(state.fields).toEqual({ phone: "invalid" });
      expect(state.step).toBeUndefined();
    }
    expect(auth.requestPhoneCode).not.toHaveBeenCalled();
  });

  it("a number the backend refuses is a phone error; too many requests is its own error", async () => {
    auth.requestPhoneCode.mockResolvedValueOnce({ ok: false, code: "invalid_input", status: 400 });
    expect((await loginAction({}, form(send))).fields).toEqual({ phone: "invalid" });
    auth.requestPhoneCode.mockResolvedValueOnce({ ok: false, code: "rate_limited", status: 429 });
    expect(await loginAction({}, form(send))).toEqual({
      actor: "business",
      channel: "sms",
      error: "rate_limited",
    });
  });

  it("a resend that is refused stays on the code step with its timer", async () => {
    const onCodeStep = { ...codeSent, sentAt: 1000 };
    auth.requestPhoneCode.mockResolvedValueOnce({ ok: false, code: "rate_limited", status: 429 });
    const state = await loginAction(onCodeStep, form(send));
    expect(state).toEqual({ ...onCodeStep, error: "rate_limited" });
  });

  it("verify posts the sent phone", async () => {
    auth.requestPhoneCode.mockResolvedValue({ ok: true, data: { phone: normalised } });
    auth.checkPhoneCode.mockResolvedValue({
      ok: true,
      data: { actor: "business", accountId: "b1", accessToken: "jwt", expiresInMinutes: 60 },
    });
    const state = await loginAction({}, form(send));
    // The code step of login-form.tsx posts `state.phone` in its hidden `phone` input.
    const verify = form({ ...send, intent: "verify", phone: state.phone ?? "", code: "0000" });
    // A business account lands on its dashboard.
    await expect(loginAction(state, verify)).rejects.toThrow("redirect /ar/business");
    expect(auth.checkPhoneCode).toHaveBeenCalledWith(expect.anything(), "business", {
      phone: typed,
      code: "0000",
    });
    expect(auth.startSession).toHaveBeenCalledOnce();
  });

  it("a wrong, empty or short code keeps both phones and the timer", async () => {
    const onCodeStep = { ...codeSent, sentAt: 1000 };
    auth.checkPhoneCode.mockResolvedValue({ ok: false, code: "invalid_credentials", status: 401 });
    const verify = { ...send, intent: "verify" };
    expect(await loginAction(onCodeStep, form({ ...verify, code: "1111" }))).toEqual({
      ...onCodeStep,
      error: "invalid_credentials",
    });
    expect(await loginAction(onCodeStep, form({ ...verify, code: "" }))).toEqual({
      ...onCodeStep,
      fields: { code: "required" },
    });
    expect(await loginAction(onCodeStep, form({ ...verify, code: "12" }))).toEqual({
      ...onCodeStep,
      fields: { code: "invalid" },
    });
    expect(auth.checkPhoneCode).toHaveBeenCalledOnce();
  });

  it("an ordinary user lands on the account page, or on `next`", async () => {
    auth.checkPhoneCode.mockResolvedValue({
      ok: true,
      data: { actor: "ordinary", accountId: "o1", accessToken: "jwt", expiresInMinutes: 60 },
    });
    const verify = { ...send, actor: "ordinary", intent: "verify", code: "0000" };
    await expect(loginAction({}, form(verify))).rejects.toThrow("redirect /ar/account");
    await expect(loginAction({}, form({ ...verify, next: "/ar/stays?city=1" }))).rejects.toThrow(
      "redirect /ar/stays?city=1",
    );
  });
});

describe("loginAction email login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  const login = { locale: "ar", intent: "email", email: "sara@example.com", password: "secret12" };

  it("one message per field: required, bad email format; the email comes back", async () => {
    expect(await loginAction({}, form({ ...login, email: "", password: "" }))).toEqual({
      fields: { email: "required", password: "required" },
      email: "",
    });
    expect(await loginAction({}, form({ ...login, email: "sara@" }))).toEqual({
      fields: { email: "invalid" },
      email: "sara@",
    });
    expect(auth.ordinaryEmailLogin).not.toHaveBeenCalled();
  });

  it("a wrong password or an unknown email is wrong credentials, from the backend", async () => {
    auth.ordinaryEmailLogin.mockResolvedValueOnce({
      ok: false,
      code: "invalid_input",
      status: 400,
    });
    expect(await loginAction({}, form(login))).toEqual({
      error: "invalid_credentials",
      email: login.email,
    });
    auth.ordinaryEmailLogin.mockResolvedValueOnce({ ok: false, code: "rate_limited", status: 429 });
    expect((await loginAction({}, form(login))).error).toBe("rate_limited");
  });
});
