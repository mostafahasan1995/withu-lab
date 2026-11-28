import type { ReactNode } from "react";
import { SiteFrame } from "@/components/site/site-frame";

/** The login page keeps the public site header and footer (it is outside the (site) group). */
export default function LoginLayout({ children }: { children: ReactNode }) {
  return <SiteFrame>{children}</SiteFrame>;
}
