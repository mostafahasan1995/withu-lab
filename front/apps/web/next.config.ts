import path from "node:path";
import { staticSecurityHeaders } from "@withu/config/next";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Monorepo root, so standalone output and Turbopack see packages/*.
const root = path.join(process.cwd(), "../..");

const config: NextConfig = {
  output: "standalone",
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
    // The unit form posts its photos through a server action (a 5 MB cover and 20 MB of other
    // photos at most, src/lib/business/unit-photos.ts); proxy.ts runs first and buffers the body.
    serverActions: { bodySizeLimit: "30mb" },
    proxyClientMaxBodySize: "30mb",
  },
  async headers() {
    // The Content-Security-Policy (with a per-request nonce) is set in src/proxy.ts.
    return [{ source: "/:path*", headers: staticSecurityHeaders("web") }];
  },
};

export default withNextIntl(config);
