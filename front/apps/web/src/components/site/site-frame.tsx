import { readSession } from "@withu/auth";
import type { Locale } from "@withu/i18n";
import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { sessionConfig } from "@/lib/auth";
import { getStayCities } from "@/lib/catalog/stays-data";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** Header, page and footer of the public site. Used by (site)/layout.tsx and the login layout. */
export async function SiteFrame({ children }: { children: ReactNode }) {
  const locale = (await getLocale()) as Locale;
  const [session, cities] = await Promise.all([
    readSession(sessionConfig()),
    getStayCities(locale),
  ]);
  return (
    <>
      <SiteHeader signedIn={Boolean(session)} cities={cities} />
      <div className="flex flex-1 flex-col">{children}</div>
      <SiteFooter />
    </>
  );
}
