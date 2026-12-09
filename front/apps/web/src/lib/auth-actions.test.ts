import { beforeEach, describe, expect, it, vi } from "vitest";
import { loginAction, type LoginState } from "./auth-actions";

const auth = vi.hoisted(() => ({
  requestPhoneCode: vi.fn(),
  checkPhoneCode: vi.fn(),
  startSession: vi.fn(),
}));

// The real modules need a Next.js request (cookies, env); only the phone flow is tested here.
vi.mock("@withu/auth", () => ({
  ...auth,
  backendLogout: vi.fn(),
  endSession: vi.fn(),
  ordinaryEmailLogin: vi.fn(),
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

  it("business send keeps the typed phone and shows the normalised one", async () => {
    auth.requestPhoneCode.mockResolvedValue({ ok: true, data: { phone: normalised } });
    const state = await loginAction({}, form(send));
    expect(auth.requestPhoneCode).toHaveBeenCalledWith(expect.anything(), "business", {
      phone: typed,
      type_message: "sms",
    });
    expect(state).toEqual(codeSent);
  });

  it("verify posts the typed phone, not the normalised one", async () => {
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

  it("a wrong code keeps both phones", async () => {
    auth.checkPhoneCode.mockResolvedValue({ ok: false, code: "invalid_credentials", status: 401 });
    const state = await loginAction(codeSent, form({ ...send, intent: "verify", code: "1111" }));
    expect(state).toEqual({ ...codeSent, error: "invalid_credentials" });
  });

  it("ordinary keeps the typed phone too", async () => {
    auth.requestPhoneCode.mockResolvedValue({ ok: true, data: { phone: typed } });
    const state = await loginAction({}, form({ ...send, actor: "ordinary" }));
    expect(state).toEqual({ ...codeSent, actor: "ordinary", sentTo: typed });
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
