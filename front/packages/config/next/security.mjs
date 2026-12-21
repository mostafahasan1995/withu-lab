/**
 * Security headers shared by apps/web and apps/admin.
 * Static headers go in next.config `headers()`; the CSP needs a fresh nonce per request,
 * so each app's proxy.ts sets it with `buildCsp`.
 */

/** 128-bit random nonce, base64. Works in the Node and Edge runtimes. */
export function createNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

export function buildCsp({ nonce, app, dev = false }) {
  const directives = {
    "default-src": ["'self'"],
    // 'strict-dynamic' lets the nonced Next.js scripts load their chunks; no 'unsafe-inline'.
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      // The map labels' Arabic shaping plugin (web) is WebAssembly; this allows only wasm, not eval.
      ...(app === "web" ? ["'wasm-unsafe-eval'"] : []),
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    // Dev (HMR) injects style tags without a nonce.
    "style-src": ["'self'", dev ? "'unsafe-inline'" : `'nonce-${nonce}'`],
    "img-src": ["'self'", "data:", "blob:"],
    "font-src": ["'self'"],
    // The browser only talks to its own app (BFF); the backend is called from the server.
    "connect-src": ["'self'", ...(dev ? ["ws:", "wss:"] : [])],
    "media-src": ["'self'"],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": [app === "admin" ? "'none'" : "'self'"],
  };
  const parts = Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`);
  if (!dev) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

export function staticSecurityHeaders(app) {
  const headers = [
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
    },
    { key: "X-Frame-Options", value: app === "admin" ? "DENY" : "SAMEORIGIN" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
  if (app === "admin") {
    headers.push({ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" });
  }
  return headers;
}
