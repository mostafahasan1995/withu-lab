import { readSession } from "@withu/auth";
import type { Locale } from "@withu/i18n";
import type { ReactNode } from "react";
import { FavouritesProvider } from "@/components/cards/favourites";
import { sessionConfig } from "@/lib/auth";
import { getStayCities } from "@/lib/catalog/stays-data";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/**
 * Header, page and footer of the public site. Used by (site)/layout.tsx and the login layout.
 * The hearts of the stay cards know whether a user (ordinary account) is signed in.
 */
export async function SiteFrame({ children, locale }: { children: ReactNode; locale: Locale }) {
  const [session, cities] = await Promise.all([
    readSession(sessionConfig()),
    getStayCities(locale),
  ]);
  return (
    <>
      <SiteHeader signedIn={Boolean(session)} cities={cities} />
      <FavouritesProvider signedIn={session?.actor === "ordinary"}>
        <div className="flex flex-1 flex-col">{children}</div>
      </FavouritesProvider>
      <SiteFooter />
    </>
  );
}
