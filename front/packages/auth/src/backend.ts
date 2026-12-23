import type { ApiClient } from "@withu/api-client";
import type { Actor } from "./actors";

/**
 * Login calls of the backend (src/auth/*.controller.ts in withunew-back). Swagger types
 * the request bodies but not the responses (`{type: object}`), so responses are checked here.
 *
 * Every login answers `{success, message, data}` where `data` is the account row plus
 * `access_token`, `token_type: "bearer"` and `expires_in` (MINUTES).
 */

export interface LoginResult {
  actor: Actor;
  accountId: string;
  accessToken: string;
  expiresInMinutes: number;
}

/** Why a call failed, mapped from the backend status for the login forms. */
export type AuthErrorCode =
  | "invalid_credentials" // 401: wrong password, unknown account, wrong or expired code
  | "deactivated" // 403: soft-deleted account
  | "invalid_input" // 400 / 422: validation (bad phone, short password, ...)
  | "rate_limited" // 429
  | "unavailable"; // 5xx, network, or an answer we do not understand

export type AuthResult<T> =
  { ok: true; data: T } | { ok: false; code: AuthErrorCode; status: number; message?: string };

export function errorCodeOf(status: number): AuthErrorCode {
  if (status === 401) return "invalid_credentials";
  if (status === 403) return "deactivated";
  if (status === 400 || status === 422) return "invalid_input";
  if (status === 429) return "rate_limited";
  return "unavailable";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Pulls the token out of a login answer; `null` when the shape is not the expected one. */
export function parseLogin(actor: Actor, body: unknown): LoginResult | null {
  const data = isRecord(body) ? body.data : undefined;
  if (!isRecord(data)) return null;
  const { id, access_token: token, expires_in: minutes } = data;
  if (typeof token !== "string" || token.length === 0) return null;
  if (typeof id !== "string" && typeof id !== "number") return null;
  if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes <= 0) return null;
  return { actor, accountId: String(id), accessToken: token, expiresInMinutes: minutes };
}

type Call = Promise<{ data?: unknown; error?: unknown; response: Response }>;

async function run<T>(
  call: () => Call,
  parse: (body: unknown) => T | null,
): Promise<AuthResult<T>> {
  let res: Awaited<Call>;
  try {
    res = await call();
  } catch {
    return { ok: false, code: "unavailable", status: 0 };
  }
  const { status } = res.response;
  if (res.response.ok) {
    const data = parse(res.data);
    return data === null ? { ok: false, code: "unavailable", status } : { ok: true, data };
  }
  const message =
    isRecord(res.error) && typeof res.error.message === "string" ? res.error.message : undefined;
  return { ok: false, code: errorCodeOf(status), status, message };
}

/** `POST admin/login` (email + password). */
export function adminLogin(api: ApiClient, body: { email: string; password: string }) {
  return run(
    () => api.POST("/api/v1/admin/login", { body }),
    (b) => parseLogin("admin", b),
  );
}

/** `POST employees/login` (employee_name + password). */
export function employeeLogin(api: ApiClient, body: { employee_name: string; password: string }) {
  return run(
    () => api.POST("/api/v1/employees/login", { body }),
    (b) => parseLogin("employee", b),
  );
}

export type PhoneActor = "business" | "ordinary";
export type OtpChannel = "sms" | "whatsapp";

/**
 * `POST business/login` or `POST ordinaries/login`: sends a 4-digit code and creates the
 * account on first use. Both take a Saudi mobile only and answer the phone the code went to,
 * normalised to 9665...; `business/login` takes 10-11 characters (05...). Both `checkCode`
 * routes take any form of it (05..., 5... or 9665...). A new code for the same phone within
 * 60 seconds is refused (429).
 */
export function requestPhoneCode(
  api: ApiClient,
  actor: PhoneActor,
  body: { phone: string; type_message: OtpChannel },
) {
  const call =
    actor === "business"
      ? () => api.POST("/api/v1/business/login", { body })
      : () => api.POST("/api/v1/ordinaries/login", { body });
  return run(call, (b) => {
    const data = isRecord(b) ? b.data : undefined;
    // business: `data` is the phone; ordinary: `data` is `{phone}`.
    const phone = isRecord(data) ? data.phone : data;
    return typeof phone === "string" && phone.length > 0 ? { phone } : null;
  });
}

/** `POST business/checkCode` or `POST ordinaries/checkCode` (202 with the token). */
export function checkPhoneCode(
  api: ApiClient,
  actor: PhoneActor,
  body: { phone: string; code: string },
) {
  const call =
    actor === "business"
      ? () => api.POST("/api/v1/business/checkCode", { body })
      : () => api.POST("/api/v1/ordinaries/checkCode", { body });
  return run(call, (b) => parseLogin(actor, b));
}

/** `POST ordinaries/loginOldEmail`: email + password of an ordinary account. */
export function ordinaryEmailLogin(api: ApiClient, body: { email: string; password: string }) {
  return run(
    () => api.POST("/api/v1/ordinaries/loginOldEmail", { body }),
    (b) => parseLogin("ordinary", b),
  );
}

/**
 * Revokes the token on the backend. Only business and ordinary have a logout route;
 * admin and employee tokens are simply dropped with the session.
 */
export async function backendLogout(api: ApiClient, actor: Actor): Promise<void> {
  try {
    if (actor === "business") await api.GET("/api/v1/business/logout");
    else if (actor === "ordinary") await api.GET("/api/v1/ordinaries/logout");
  } catch {
    // The local session is ended anyway.
  }
}
