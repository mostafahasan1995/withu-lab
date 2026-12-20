import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FavoritesView } from "@/components/account/favorites/favorites-view";
import { ListError } from "@/components/business/customers/list-parts";
import { getMyFavorites } from "@/lib/account/favorites-data";
import { accountRoutes } from "@/lib/account/routes";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.userDashboard.nav" });
  return { title: t("favorites"), robots: { index: false } };
}

/**
 * «المفضلة» (design A08): the user's saved lists and the «شوهدت مؤخراً» row, read with the user's
 * token (src/lib/account/favorites-data.ts).
 */
export default async function FavoritesPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.favorites");
  const result = await getMyFavorites(locale);
  if (result.state === "error") {
    return (
      <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
        <ListError title={t("error")} retryHref={accountRoutes.favorites} />
      </div>
    );
  }
  return <FavoritesView lists={result.lists} recent={result.recent} />;
}
