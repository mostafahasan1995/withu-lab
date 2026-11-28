import "server-only";
import { getIronSession, type IronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { isActorAllowed, type ActorOf, type AppName } from "./actors";
import { cookieNameOf } from "./cookie";

/**
 * What the encrypted session cookie holds. The backend token never reaches browser JavaScript.
 * Timestamps are numbers (iron-session v9 rejects Date objects).
 */
export interface SessionData<A extends AppName = AppName> {
  accessToken: string;
  actor: ActorOf<A>;
  accountId: string;
  /** Unix ms when the backend token expires. */
  expiresAt: number;
}

export interface SessionConfig {
  app: AppName;
  /** iron-session password, at least 32 characters, different for each app. */
  secret: string;
  /** Plain-http local dev only (`next dev`): `__Host-` cookies need Secure, so the prefix is dropped too. */
  insecureDevCookie?: boolean;
}

/**
 * iron-session options per the plan: HttpOnly, Secure, Path=/, `__Host-` prefix,
 * SameSite=Lax for web and Strict for admin. The lifetime is set per login from the
 * backend's `expires_in` (see `ttlFromExpiresIn`).
 */
export function sessionOptions(config: SessionConfig, ttlSeconds?: number): SessionOptions {
  if (config.secret.length < 32) {
    throw new Error("Session secret must be at least 32 characters");
  }
  const secure = !config.insecureDevCookie;
  return {
    password: config.secret,
    cookieName: cookieNameOf(config.app, config.insecureDevCookie),
    ...(ttlSeconds === undefined ? {} : { ttl: ttlSeconds }),
    cookieOptions: {
      httpOnly: true,
      secure,
      sameSite: config.app === "admin" ? "strict" : "lax",
      path: "/",
    },
  };
}

/** The backend sends `expires_in` in MINUTES (token.service.ts, like the old Laravel API). */
export function ttlFromExpiresIn(expiresInMinutes: number): number {
  return Math.max(0, Math.floor(expiresInMinutes * 60));
}

/** Longest session per app, whatever the backend token allows: 7 days web, 12 hours admin. */
export const APP_SESSION_TTL_SECONDS = {
  web: 7 * 24 * 60 * 60,
  admin: 12 * 60 * 60,
} as const satisfies Record<AppName, number>;

/** Session lifetime in seconds: the app cap, or the backend token lifetime when shorter. */
export function sessionTtl(app: AppName, expiresInMinutes: number): number {
  return Math.min(APP_SESSION_TTL_SECONDS[app], ttlFromExpiresIn(expiresInMinutes));
}

/** Reads the session of the current request (Server Components, Server Actions, Route Handlers). */
export async function getSession<A extends AppName>(
  config: SessionConfig & { app: A },
): Promise<IronSession<SessionData<A>>> {
  return getIronSession<SessionData<A>>(
    await cookies(),
    sessionOptions(config, APP_SESSION_TTL_SECONDS[config.app]),
  );
}

/** A session is usable when it has a token, an actor this app accepts, and has not expired. */
export function isSessionValid<A extends AppName>(
  app: A,
  data: Partial<SessionData>,
  now = Date.now(),
): data is SessionData<A> {
  return (
    typeof data.accessToken === "string" &&
    data.accessToken.length > 0 &&
    typeof data.accountId === "string" &&
    isActorAllowed(app, data.actor) &&
    typeof data.expiresAt === "number" &&
    data.expiresAt > now
  );
}

/**
 * Stores a new login in the cookie (Server Actions and Route Handlers only).
 * Cookie Max-Age and the seal both end at `sessionTtl`.
 */
export async function startSession<A extends AppName>(
  config: SessionConfig & { app: A },
  login: { actor: ActorOf<A>; accountId: string; accessToken: string; expiresInMinutes: number },
): Promise<SessionData<A>> {
  const ttl = sessionTtl(config.app, login.expiresInMinutes);
  const session = await getIronSession<SessionData<A>>(
    await cookies(),
    sessionOptions(config, ttl),
  );
  const data: SessionData<A> = {
    accessToken: login.accessToken,
    actor: login.actor,
    accountId: login.accountId,
    expiresAt: Date.now() + ttl * 1000,
  };
  Object.assign(session, data);
  await session.save();
  return data;
}

/** The current valid session, or `null`. Never writes the cookie, so it works in Server Components. */
export async function readSession<A extends AppName>(
  config: SessionConfig & { app: A },
): Promise<SessionData<A> | null> {
  const { accessToken, actor, accountId, expiresAt } = await getSession(config);
  const data = { accessToken, actor, accountId, expiresAt };
  return isSessionValid(config.app, data) ? data : null;
}

/** Deletes the session cookie (Server Actions and Route Handlers only). */
export async function endSession(config: SessionConfig): Promise<void> {
  (await getSession(config)).destroy();
}
