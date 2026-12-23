import "server-only";
import { redirect as nextRedirect } from "next/navigation";
import { env } from "@/env";
import { adminUrl } from "./base-path";

/** Next Server Action and Server Component redirects need an explicit base path. */
export function redirect(path: string, type?: Parameters<typeof nextRedirect>[1]): never {
  return nextRedirect(adminUrl(path, env().APP_URL), type);
}
