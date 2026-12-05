import { cn } from "@withu/ui";
import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ExperiencesResults } from "@/components/experiences/experiences-results";
import { ExperiencesSearch } from "@/components/experiences/experiences-search";
import { CatalogIntro } from "@/components/site/catalog-intro";
import { siteContainer } from "@/components/site/container";
import { searchExperiences } from "@/lib/catalog/experiences-data";
import { getSearchCities } from "@/lib/catalog/home-data";
import { parseExperienceFilters } from "@/lib/experiences/filters";
import { parseSearch } from "@/lib/search/query";
import { readerOf } from "@/lib/stays/filters";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.experiences.meta" });
  return { title: t("title"), description: t("description") };
}

/** All experiences: search bar prefilled from the URL, then the grid or the map, pages. */
export default async function ExperiencesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const read = readerOf(await searchParams);
  const search = parseSearch(read);
  const filters = parseExperienceFilters(read);

  const [cities, results] = await Promise.all([
    getSearchCities(locale),
    searchExperiences(locale, filters, search),
  ]);

  return (
    <main className={cn(siteContainer, "flex-1 pb-20 lg:pb-[7.5rem]")}>
      <CatalogIntro
        namespace="web.experiences"
        search={<ExperiencesSearch cities={cities} initial={search} filters={filters} />}
      />
      <ExperiencesResults filters={filters} results={results} />
    </main>
  );
}
