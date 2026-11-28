/**
 * Return path after login: only same-site paths, never `//evil.com`, `/\evil.com` or `https://...`.
 * Anything else falls back to `fallback`.
 */
export function safeRedirectPath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  // Control characters (tabs and newlines are dropped by URL parsers) and backslashes.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\\]/.test(value)) return fallback;
  return value;
}
