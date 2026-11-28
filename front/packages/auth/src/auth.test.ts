import { describe, expect, it } from "vitest";
import { isActorAllowed } from "./actors";
import { safeRedirectPath } from "./redirect";
import { cookieNameOf } from "./cookie";
import { isSessionValid, sessionOptions, sessionTtl, ttlFromExpiresIn } from "./session";
import type { ApiClient } from "@withu/api-client";
import { errorCodeOf, parseLogin, requestPhoneCode, adminLogin, checkPhoneCode } from "./backend";

const secret = "x".repeat(32);

describe("sessionOptions", () => {
  it("web cookie: __Host-, HttpOnly, Secure, SameSite=Lax, Path=/", () => {
    const o = sessionOptions({ app: "web", secret });
    expect(o.cookieName).toBe("__Host-withu_web_session");
    expect(o.cookieOptions).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/" });
  });

  it("admin cookie: SameSite=Strict and its own name", () => {
    const o = sessionOptions({ app: "admin", secret }, 3600);
    expect(o.cookieName).toBe("__Host-withu_admin_session");
    expect(o.cookieOptions?.sameSite).toBe("strict");
    expect(o.ttl).toBe(3600);
  });

  it("rejects a short secret", () => {
    expect(() => sessionOptions({ app: "web", secret: "short" })).toThrow();
  });

  it("drops Secure and the prefix only for local http", () => {
    expect(cookieNameOf("web", true)).toBe("withu_web_session");
    expect(
      sessionOptions({ app: "web", secret, insecureDevCookie: true }).cookieOptions?.secure,
    ).toBe(false);
  });

  it("converts the backend's expires_in from minutes to seconds", () => {
    expect(ttlFromExpiresIn(60)).toBe(3600);
  });
});

describe("isActorAllowed", () => {
  it("keeps web accounts out of admin and staff out of web", () => {
    expect(isActorAllowed("admin", "admin")).toBe(true);
    expect(isActorAllowed("admin", "employee")).toBe(true);
    expect(isActorAllowed("admin", "ordinary")).toBe(false);
    expect(isActorAllowed("admin", "business")).toBe(false);
    expect(isActorAllowed("web", "admin")).toBe(false);
    expect(isActorAllowed("web", "ordinary")).toBe(true);
  });
});

describe("safeRedirectPath", () => {
  it("accepts internal paths only", () => {
    expect(safeRedirectPath("/ar/account?tab=1")).toBe("/ar/account?tab=1");
    for (const bad of [
      "//evil.com",
      "/\\evil.com",
      "https://evil.com",
      "javascript:alert(1)",
      "",
      null,
    ]) {
      expect(safeRedirectPath(bad, "/ar")).toBe("/ar");
    }
  });
});

describe("sessionTtl", () => {
  it("caps web at 7 days and admin at 12 hours", () => {
    const tenYears = 5_256_000; // backend default JWT_TTL, minutes
    expect(sessionTtl("web", tenYears)).toBe(7 * 24 * 3600);
    expect(sessionTtl("admin", tenYears)).toBe(12 * 3600);
  });

  it("uses the backend token lifetime when it is shorter", () => {
    expect(sessionTtl("admin", 30)).toBe(1800);
  });
});

describe("isSessionValid", () => {
  const base = { accessToken: "t", accountId: "1", actor: "admin", expiresAt: 2_000 } as const;
  it("accepts a live session of an allowed actor", () => {
    expect(isSessionValid("admin", base, 1_000)).toBe(true);
  });
  it("rejects expired, empty, or other-app sessions", () => {
    expect(isSessionValid("admin", base, 3_000)).toBe(false);
    expect(isSessionValid("admin", {}, 1_000)).toBe(false);
    expect(isSessionValid("web", base, 1_000)).toBe(false);
  });
});

describe("parseLogin", () => {
  it("reads id, access_token and expires_in from data", () => {
    const body = {
      success: true,
      message: "ok",
      data: { id: "u1", access_token: "jwt", token_type: "bearer", expires_in: 60 },
    };
    expect(parseLogin("ordinary", body)).toEqual({
      actor: "ordinary",
      accountId: "u1",
      accessToken: "jwt",
      expiresInMinutes: 60,
    });
  });

  it("returns null for anything else", () => {
    expect(parseLogin("admin", null)).toBeNull();
    expect(parseLogin("admin", { data: { id: "1", expires_in: 60 } })).toBeNull();
    expect(parseLogin("admin", { data: { id: "1", access_token: "x", expires_in: 0 } })).toBeNull();
  });
});

describe("errorCodeOf", () => {
  it("maps backend statuses", () => {
    expect(errorCodeOf(401)).toBe("invalid_credentials");
    expect(errorCodeOf(403)).toBe("deactivated");
    expect(errorCodeOf(422)).toBe("invalid_input");
    expect(errorCodeOf(429)).toBe("rate_limited");
    expect(errorCodeOf(500)).toBe("unavailable");
  });
});

describe("backend calls", () => {
  const reply = (status: number, body: unknown) =>
    ({
      POST: async () => ({
        response: new Response(null, { status }),
        ...(status < 400 ? { data: body } : { error: body }),
      }),
    }) as unknown as ApiClient;

  it("returns the normalised phone of both answer shapes", async () => {
    const business = await requestPhoneCode(reply(200, { data: "966512345678" }), "business", {
      phone: "0512345678",
      type_message: "sms",
    });
    expect(business).toEqual({ ok: true, data: { phone: "966512345678" } });
    const ordinary = await requestPhoneCode(reply(200, { data: { phone: "9665" } }), "ordinary", {
      phone: "9665",
      type_message: "sms",
    });
    expect(ordinary).toEqual({ ok: true, data: { phone: "9665" } });
  });

  it("posts the phone to checkCode exactly as given (business normalises it again)", async () => {
    const calls: unknown[][] = [];
    const api = {
      POST: async (...args: unknown[]) => {
        calls.push(args);
        return {
          response: new Response(null, { status: 202 }),
          data: { data: { id: "b1", access_token: "jwt", expires_in: 60 } },
        };
      },
    } as unknown as ApiClient;
    const res = await checkPhoneCode(api, "business", { phone: "0512345678", code: "0000" });
    expect(calls).toEqual([
      ["/api/v1/business/checkCode", { body: { phone: "0512345678", code: "0000" } }],
    ]);
    expect(res.ok).toBe(true);
  });

  it("turns a 401 into invalid_credentials with the backend message", async () => {
    const res = await adminLogin(reply(401, { success: false, message: "no" }), {
      email: "a@b.c",
      password: "x",
    });
    expect(res).toEqual({ ok: false, code: "invalid_credentials", status: 401, message: "no" });
  });

  it("treats a network error as unavailable", async () => {
    const api = {
      POST: async () => {
        throw new Error("down");
      },
    } as unknown as ApiClient;
    const res = await adminLogin(api, { email: "a@b.c", password: "x" });
    expect(res).toEqual({ ok: false, code: "unavailable", status: 0 });
  });
});
