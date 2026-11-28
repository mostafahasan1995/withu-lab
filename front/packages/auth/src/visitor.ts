import "server-only";
import { headers } from "next/headers";

/** An IPv4 or IPv6 address as written in X-Forwarded-For (no ports, no names). */
const IP = /^[0-9A-Fa-f:.]{2,45}$/;

/**
 * The visitor's IP from the headers of a request to this server: the last X-Forwarded-For entry,
 * the one the proxy in front of this server (or Next.js itself, from the socket) wrote. Entries
 * before it come from the client and are not trusted. `undefined` when there is none.
 */
export function visitorIpOf(requestHeaders: Pick<Headers, "get">): string | undefined {
  const forwarded = requestHeaders.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  const ip = forwarded || requestHeaders.get("x-real-ip")?.trim();
  return ip && IP.test(ip) ? ip : undefined;
}

/**
 * The visitor's IP of the request being rendered, for `createApiClient({ forwardedFor })`: the
 * backend then rate limits per visitor instead of per web server. `undefined` outside a request.
 */
export async function visitorIp(): Promise<string | undefined> {
  try {
    return visitorIpOf(await headers());
  } catch {
    return undefined;
  }
}
