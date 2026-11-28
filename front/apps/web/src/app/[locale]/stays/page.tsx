import { cn } from "@withu/ui";
import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CatalogIntro } from "@/components/site/catalog-intro";
import { siteContainer } from "@/components/site/container";
import { StaysResults } from "@/components/stays/stays-results";
import { StaysSearch } from "@/components/stays/stays-search";
import { getSearchCities } from "@/lib/catalog/home-data";
import { getStayFilterOptions, searchStays } from "@/lib/catalog/stays-data";
import { parseSearch } from "@/lib/search/query";
import { parseFilters, readerOf } from "@/lib/stays/filters";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.stays.meta" });
  return { title: t("title"), description: t("description") };
}

/** All stays: search bar prefilled from the URL, filters, grid or map, pages. */
export default async function StaysPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const read = readerOf(await searchParams);
  const search = parseSearch(read);
  const filters = parseFilters(read);

  const [cities, options, results] = await Promise.all([
    getSearchCities(locale),
    getStayFilterOptions(locale),
    searchStays(locale, filters, search),
  ]);

  return (
    <main className={cn(siteContainer, "flex-1 pb-20 lg:pb-[120px]")}>
      <CatalogIntro
        namespace="web.stays"
        search={<StaysSearch cities={cities} initial={search} filters={filters} />}
      />
      <StaysResults filters={filters} options={options} results={results} />
    </main>
  );
}
