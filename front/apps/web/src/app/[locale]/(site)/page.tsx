import { isLocale } from "@withu/i18n";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FeaturedStays } from "@/components/home/featured-stays";
import { Hero } from "@/components/home/hero";
import { CategoriesRow } from "@/components/site/categories-row";
import {
  AppDownload,
  CategoriesSection,
  ExperiencesSection,
  ProviderPromo,
  StarsBanner,
  StepsStrip,
} from "@/components/home/sections";
import {
  type CategoryKey,
  getFeaturedExperiences,
  getFeaturedStays,
  getSearchCities,
  getStayCategories,
} from "@/lib/catalog/home-data";
import { getStayFilterOptions } from "@/lib/catalog/stays-data";

type Props = { params: Promise<{ locale: string }> };

export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.home.categories");
  const categoryText = (key: CategoryKey) => ({
    title: t(`${key}.title`),
    description: t(`${key}.description`),
  });

  const [cities, categories, stays, experiences, options] = await Promise.all([
    getSearchCities(locale),
    getStayCategories(locale, categoryText),
    getFeaturedStays(locale),
    getFeaturedExperiences(locale),
    getStayFilterOptions(locale),
  ]);

  return (
    <main className="flex flex-1 flex-col">
      <CategoriesRow categories={options.types} options={options} />
      <Hero cities={cities} />
      <StepsStrip />
      <CategoriesSection categories={categories} />
      <FeaturedStays stays={stays} />
      <ProviderPromo />
      <ExperiencesSection experiences={experiences} />
      <AppDownload />
      <StarsBanner />
    </main>
  );
}
