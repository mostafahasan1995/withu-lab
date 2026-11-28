import createClient, { type ClientOptions } from "openapi-fetch";
import type { paths } from "./schema";

export type { components, paths } from "./schema";

/** Every successful backend response is wrapped like this (response-envelope.interceptor.ts). */
export interface ApiEnvelope<T> {
  success: true;
  message: string;
  data: T | null;
}

export interface ApiClientOptions extends Omit<ClientOptions, "baseUrl"> {
  /** Backend origin, e.g. https://api.example.com. Swagger paths already start with `/api/v1`. */
  apiUrl: string;
  /** `ar` or `en`; the backend reads it from the `lang` header. */
  lang?: string;
  /** Backend bearer token. Server side only; never pass it to the browser. */
  accessToken?: string;
  /**
   * The visitor's IP, read for each request and sent as X-Forwarded-For, so the backend rate
   * limits visitors and not this server (it trusts the header only from its TRUST_PROXY_HOPS
   * proxies). `visitorIp` of `@withu/auth` reads it from the request being rendered.
   */
  forwardedFor?: () => string | undefined | Promise<string | undefined>;
}

/** Global prefix of the backend (app.setup.ts); `/health` is the only route outside it. */
export const API_PREFIX = "/api/v1";

/** Typed client for the With U backend. Used on the Next.js server (BFF), not in the browser. */
export function createApiClient({
  apiUrl,
  lang,
  accessToken,
  headers,
  forwardedFor,
  ...rest
}: ApiClientOptions) {
  const client = createClient<paths>({
    ...rest,
    baseUrl: apiUrl.replace(/\/+$/, ""),
    headers: {
      ...(headers as Record<string, string> | undefined),
      ...(lang ? { lang } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });
  if (forwardedFor) {
    client.use({
      async onRequest({ request }) {
        const ip = await forwardedFor();
        if (ip) request.headers.set("X-Forwarded-For", ip);
        return request;
      },
    });
  }
  return client;
}

export type ApiClient = ReturnType<typeof createApiClient>;
