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
}

/** Global prefix of the backend (app.setup.ts); `/health` is the only route outside it. */
export const API_PREFIX = "/api/v1";

/** Typed client for the With U backend. Used on the Next.js server (BFF), not in the browser. */
export function createApiClient({ apiUrl, lang, accessToken, headers, ...rest }: ApiClientOptions) {
  return createClient<paths>({
    ...rest,
    baseUrl: apiUrl.replace(/\/+$/, ""),
    headers: {
      ...(headers as Record<string, string> | undefined),
      ...(lang ? { lang } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });
}

export type ApiClient = ReturnType<typeof createApiClient>;
