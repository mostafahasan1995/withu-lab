import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FavoritesTitle } from "@/components/account/favorites/favorites-parts";
import { ListUnitsView } from "@/components/account/favorites/list-view";
import { ListError } from "@/components/business/customers/list-parts";
import { favoriteListHref } from "@/lib/account/favorites";
import { getMyFavoriteList } from "@/lib/account/favorites-data";
import { accountRoutes } from "@/lib/account/routes";

type Props = { params: Promise<{ locale: string; listId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, listId } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.userDashboard.nav" });
  const result = await getMyFavoriteList(locale, listId);
  return {
    title: result.state === "ok" ? `${result.list.name} - ${t("favorites")}` : t("favorites"),
    robots: { index: false },
  };
}

/**
 * One of the user's lists (design A08 -1): its name with the back box, its unit count, and its
 * units with the red heart and the note line. Another user's list is not found (the backend
 * answers 404).
 */
export default async function FavoriteListPage({ params }: Props) {
  const { locale, listId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.favorites");
  const result = await getMyFavoriteList(locale, listId);
  if (result.state === "not_found") notFound();

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      {result.state === "ok" ? (
        <>
          <FavoritesTitle
            title={result.list.name}
            subtitle={t("unitsCount", { count: result.units.length })}
            backHref={accountRoutes.favorites}
            backLabel={t("back")}
          />
          <ListUnitsView listId={result.list.id} units={result.units} />
        </>
      ) : (
        <ListError title={t("list.error")} retryHref={favoriteListHref(listId)} />
      )}
    </div>
  );
}
