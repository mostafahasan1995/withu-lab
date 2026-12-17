import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCsp, createNonce, staticSecurityHeaders } from "./security.mjs";

test("production CSP: nonce, no unsafe-inline, admin cannot be framed", () => {
  const csp = buildCsp({ nonce: "abc", app: "admin" });
  assert.match(csp, /script-src 'self' 'nonce-abc' 'strict-dynamic'/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /connect-src 'self';/);
});

test("web CSP allows WebAssembly (map labels' Arabic shaping) but never eval", () => {
  const csp = buildCsp({ nonce: "abc", app: "web" });
  assert.match(csp, /script-src 'self' 'nonce-abc' 'strict-dynamic' 'wasm-unsafe-eval';/);
  assert.doesNotMatch(csp, / 'unsafe-eval'|unsafe-inline/);
  assert.doesNotMatch(buildCsp({ nonce: "abc", app: "admin" }), /wasm-unsafe-eval/);
});

test("nonces are random", () => {
  assert.notEqual(createNonce(), createNonce());
});

test("admin gets noindex, web does not", () => {
  const keys = (app) => staticSecurityHeaders(app).map((h) => h.key);
  assert.ok(keys("admin").includes("X-Robots-Tag"));
  assert.ok(!keys("web").includes("X-Robots-Tag"));
});
