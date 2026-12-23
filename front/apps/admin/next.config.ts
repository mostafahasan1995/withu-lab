import path from "node:path";
import { staticSecurityHeaders } from "@withu/config/next";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Monorepo root, so standalone output and Turbopack see packages/*.
const root = path.join(process.cwd(), "../..");

// Admin is served under a path on the shared host (v2.withu.sa/admin), so Next must
// emit every route and asset under that prefix. Set ADMIN_BASE_PATH="" to serve admin
// at a domain root again (e.g. its own subdomain).
const basePath = process.env.ADMIN_BASE_PATH ?? "/admin";

const config: NextConfig = {
  output: "standalone",
  basePath: basePath || undefined,
  outputFileTracingRoot: root,
  turbopack: { root },
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    "@withu/api-client",
    "@withu/auth",
    "@withu/i18n",
    "@withu/theme",
    "@withu/ui",
  ],
  experimental: {
    // The banner and footer forms post their images through server actions (10 MB at most, the
    // backend's limit); proxy.ts runs first and buffers the body.
    serverActions: { bodySizeLimit: "12mb" },
    proxyClientMaxBodySize: "12mb",
  },
  async headers() {
    // The Content-Security-Policy (with a per-request nonce) is set in src/proxy.ts.
    return [{ source: "/:path*", headers: staticSecurityHeaders("admin") }];
  },
};

export default withNextIntl(config);
