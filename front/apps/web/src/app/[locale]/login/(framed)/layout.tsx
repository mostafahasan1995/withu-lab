import type { ReactNode } from "react";
import { SiteFrame } from "@/components/site/site-frame";

/**
 * The chooser and the user sign-in keep the public site header and footer (they are outside the
 * (site) group). The business flow (/login/business) has its own full-page layout.
 */
export default function LoginLayout({ children }: { children: ReactNode }) {
  return <SiteFrame>{children}</SiteFrame>;
}
