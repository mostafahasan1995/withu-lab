import type { ReactNode } from "react";
import { SiteFrame } from "@/components/site/site-frame";

/** Public pages (home, stays, experiences, account): the site header and footer. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return <SiteFrame>{children}</SiteFrame>;
}
