import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  BrowseStaysLink,
  FavoritesEmpty,
  FavoritesTitle,
} from "@/components/account/favorites/favorites-parts";
import { ListError } from "@/components/business/customers/list-parts";
import { FavouritesProvider } from "@/components/cards/favourites";
import { ListingCard } from "@/components/cards/listing-card";
import { recentViewsHref } from "@/lib/account/favorites";
import { getMyRecentViews } from "@/lib/account/favorites-data";
import { accountRoutes } from "@/lib/account/routes";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.favorites.recent" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * «شوهدت مؤخراً» (design A08 -2): the units the user opened lately, newest first (the backend
 * keeps the last 20), as stay cards whose heart saves them to a list.
 */
export default async function RecentViewsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.favorites");
  const result = await getMyRecentViews(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      {result.state === "ok" ? (
        <>
          <FavoritesTitle
            title={t("recent.title")}
            subtitle={
              result.units.length
                ? t("recent.subtitle", { count: result.units.length })
                : t("recent.none")
            }
            backHref={accountRoutes.favorites}
            backLabel={t("back")}
          />
          {result.units.length ? (
            <FavouritesProvider signedIn>
              <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {result.units.map((stay, i) => (
                  <li key={stay.id} data-recent-unit={stay.title}>
                    <ListingCard stay={stay} className="h-full w-full" priority={i < 3} />
                  </li>
                ))}
              </ul>
            </FavouritesProvider>
          ) : (
            <FavoritesEmpty
              state="no-recent"
              title={t("recent.emptyTitle")}
              body={t("recent.emptyBody")}
              action={<BrowseStaysLink />}
            />
          )}
        </>
      ) : (
        <ListError title={t("recent.error")} retryHref={recentViewsHref} />
      )}
    </div>
  );
}
