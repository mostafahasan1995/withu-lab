/** Root-relative destinations must stay within the configured admin application. */
export function adminPath(
  path: string,
  basePath = process.env.ADMIN_BASE_PATH ?? "/admin",
): string {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new Error("Admin redirects require a root-relative path");
  }
  const prefix = basePath.replace(/\/+$/, "");
  if (
    !prefix ||
    path === prefix ||
    path.startsWith(`${prefix}/`) ||
    path.startsWith(`${prefix}?`) ||
    path.startsWith(`${prefix}#`)
  )
    return path;
  return `${prefix}${path}`;
}

/** Absolute same-origin URLs avoid Next adding the base path a second time. */
export function adminUrl(
  path: string,
  appUrl: string,
  basePath = process.env.ADMIN_BASE_PATH ?? "/admin",
): string {
  return new URL(adminPath(path, basePath), new URL(appUrl).origin).href;
}
