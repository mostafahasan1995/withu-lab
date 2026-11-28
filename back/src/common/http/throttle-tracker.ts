import { normalizeIp } from '@nestjs/throttler';

/** The account behind a bearer token, checked by its signature (`TokenService.ownerOf`). */
export type TokenOwnerOf = (
  token: string,
) => Promise<{ actor: string; id: string } | null>;

export interface TrackedRequest {
  /** The client as Express sees it, see below. */
  ip?: string;
  headers: Record<string, unknown>;
}

/**
 * Whose budget of the rate limit a request uses: the account of a valid bearer token, else the
 * client IP. The web and admin apps call the API from their servers for every visitor, so with
 * the IP alone all their visitors would share the server's one budget; a token names one account
 * and cannot be forged (its signature is checked).
 *
 * `req.ip` is the socket address, or with `TRUST_PROXY_HOPS` = n the X-Forwarded-For entry the
 * n-th proxy in front of the API wrote (Express `trust proxy`). A client can add entries to the
 * header but not choose that one, so it cannot pick another IP's budget.
 */
export async function throttleTracker(
  req: TrackedRequest,
  ownerOf: TokenOwnerOf,
): Promise<string> {
  const header = req.headers.authorization;
  const [scheme, token] = typeof header === 'string' ? header.split(' ') : [];
  if (scheme?.toLowerCase() === 'bearer' && token) {
    const owner = await ownerOf(token);
    if (owner) {
      return `${owner.actor}:${owner.id}`;
    }
  }
  // Like the throttler's default tracker: an IPv6 client counts by its /64.
  return `ip:${normalizeIp(req.ip ?? '')}`;
}
