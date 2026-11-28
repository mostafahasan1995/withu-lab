import { readSession } from "@withu/auth";
import type { ReactNode } from "react";
import { sessionConfig } from "@/lib/auth";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** Header, page and footer of the public site. Used by (site)/layout.tsx and login/layout.tsx. */
export async function SiteFrame({ children }: { children: ReactNode }) {
  const signedIn = Boolean(await readSession(sessionConfig()));
  return (
    <>
      <SiteHeader signedIn={signedIn} />
      <div className="flex flex-1 flex-col">{children}</div>
      <SiteFooter />
    </>
  );
}
