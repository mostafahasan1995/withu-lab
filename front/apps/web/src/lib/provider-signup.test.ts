import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkValues,
  fieldErrorsOf,
  profileBody,
  saveOutcomeOf,
  valuesOf,
  type SignupValues,
} from "./provider-signup";
import { providerSignupAction } from "./provider-signup-actions";

const auth = vi.hoisted(() => ({
  readSession: vi.fn(),
  endSession: vi.fn(),
}));
const post = vi.hoisted(() => vi.fn());
const apiCalls = vi.hoisted(() => [] as Array<[string, string | undefined]>);

vi.mock("@withu/auth", () => ({
  ...auth,
  safeRedirectPath: (path: string | undefined, fallback: string) =>
    path && path.startsWith("/") && !path.startsWith("//") ? path : fallback,
}));
vi.mock("./auth", () => ({
  api: (locale: string, token?: string) => {
    apiCalls.push([locale, token]);
    return { POST: post };
  },
  sessionConfig: () => ({}),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

const CITY = "7d1f3c2e-0000-4000-8000-000000000001";
const filled: SignupValues = {
  fullName: "مصطفى حسن",
  establishment: "منتجع النور",
  email: "owner@example.com",
  city: CITY,
  cr: "",
};
const business = { actor: "business", accessToken: "jwt", accountId: "u1", expiresAt: 1 };

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}
const formOf = (values: SignupValues, extra: Record<string, string> = {}) =>
  form({ locale: "ar", ...values, ...extra });
const answer = (status: number, error: unknown = {}) => ({
  data: status < 300 ? { data: { id: "u1" } } : undefined,
  error,
  response: new Response(null, { status }),
});

describe("provider sign-up checks", () => {
  it("reads and trims the fields (no phone: the flow's code step had it)", () => {
    expect(valuesOf(form({ fullName: "  Ali  ", phone: "0551234599" }))).toEqual({
      fullName: "Ali",
      establishment: "",
      email: "",
      city: "",
      cr: "",
    });
  });

  it("requires every field except the commercial registration number", () => {
    expect(checkValues(valuesOf(form({})))).toEqual({
      fullName: "required",
      establishment: "required",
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

  it("maps the fields to business/register/profile (empty registration number left out)", () => {
    expect(profileBody(filled)).toEqual({
      username: "مصطفى حسن",
      company_name: "منتجع النور",
      email: "owner@example.com",
      city_id: CITY,
    });
    expect(profileBody({ ...filled, cr: "1010" })).toMatchObject({
      commercial_registration_no: "1010",
    });
  });

  it("reads the backend's 422 field errors and the other answers", () => {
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
    expect(saveOutcomeOf(401)).toBe("login");
    expect(saveOutcomeOf(409)).toBe("done");
    expect(saveOutcomeOf(403)).toBe("deactivated");
    expect(saveOutcomeOf(429)).toBe("rate_limited");
    expect(saveOutcomeOf(500)).toBe("unavailable");
    expect(saveOutcomeOf(0)).toBe("unavailable");
  });
});

describe("providerSignupAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiCalls.length = 0;
    auth.readSession.mockResolvedValue(business);
  });

  it("saves nothing while a required field is missing or wrong", async () => {
    const state = await providerSignupAction({}, formOf({ ...filled, email: "bad", city: "" }));
    expect(state).toMatchObject({
      error: "fields",
      fieldErrors: { email: "invalid", city: "required" },
      values: { ...filled, email: "bad", city: "" },
    });
    expect(post).not.toHaveBeenCalled();
  });

  it("saves the profile with the business token, then opens the dashboard or next", async () => {
    post.mockResolvedValue(answer(200));
    await expect(providerSignupAction({}, formOf(filled))).rejects.toThrow("redirect /ar/business");
    expect(post).toHaveBeenCalledWith("/api/v1/business/register/profile", {
      body: profileBody(filled),
    });
    expect(apiCalls).toEqual([["ar", "jwt"]]);

    await expect(
      providerSignupAction({}, formOf(filled, { next: "/ar/business/terms" })),
    ).rejects.toThrow("redirect /ar/business/terms");
    // An unsafe next is dropped.
    await expect(
      providerSignupAction({}, formOf(filled, { next: "//evil.example" })),
    ).rejects.toThrow("redirect /ar/business");
  });

  it("without a business session it starts the flow again (the phone step)", async () => {
    auth.readSession.mockResolvedValue(null);
    await expect(providerSignupAction({}, formOf(filled))).rejects.toThrow(
      "redirect /ar/login/business",
    );
    auth.readSession.mockResolvedValue({ ...business, actor: "ordinary" });
    await expect(
      providerSignupAction({}, formOf(filled, { next: "/ar/business/units" })),
    ).rejects.toThrow("redirect /ar/login/business?next=%2Far%2Fbusiness%2Funits");
    expect(post).not.toHaveBeenCalled();
  });

  it("keeps what was typed for a taken email or registration number", async () => {
    post.mockResolvedValue(
      answer(422, {
        errors: {
          email: ["The email has already been taken."],
          commercial_registration_no: ["The commercial registration no has already been taken."],
        },
      }),
    );
    const typed = { ...filled, cr: "1010" };
    expect(await providerSignupAction({ seq: 3 }, formOf(typed))).toEqual({
      values: typed,
      fieldErrors: { email: "taken", cr: "taken" },
      error: "fields",
      seq: 4,
    });
  });

  it("409 (a profile is set already) goes on; 401 signs out and back to the phone", async () => {
    post.mockResolvedValue(answer(409));
    await expect(providerSignupAction({}, formOf(filled))).rejects.toThrow("redirect /ar/business");
    post.mockResolvedValue(answer(401));
    await expect(providerSignupAction({}, formOf(filled))).rejects.toThrow(
      "redirect /ar/login/business",
    );
    expect(auth.endSession).toHaveBeenCalledTimes(1);
  });

  it("other failures stay on the form with what was typed", async () => {
    post.mockResolvedValue(answer(500));
    expect(await providerSignupAction({}, formOf(filled))).toEqual({
      values: filled,
      error: "unavailable",
      seq: 1,
    });
    post.mockRejectedValue(new Error("network"));
    expect(await providerSignupAction({}, formOf(filled))).toMatchObject({
      error: "unavailable",
    });
  });
});
