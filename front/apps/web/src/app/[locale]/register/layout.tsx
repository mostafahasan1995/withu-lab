import type { ReactNode } from "react";
import { SiteFrame } from "@/components/site/site-frame";

/** The sign-up pages keep the public site header and footer (they are outside the (site) group). */
export default function RegisterLayout({ children }: { children: ReactNode }) {
  return <SiteFrame>{children}</SiteFrame>;
}
