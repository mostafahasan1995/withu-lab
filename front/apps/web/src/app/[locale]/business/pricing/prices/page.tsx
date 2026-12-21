import { isLocale, type Locale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { BookingsSkeleton } from "@/components/business/bookings/bookings-table";
import { PageHeading } from "@/components/business/bookings/page-heading";
import {
  PricesEmpty,
  PricesError,
  PricesResults,
  PricesToolbar,
} from "@/components/business/prices/prices-list";
import { parsePriceFilters, pricesHref, type PriceFilters } from "@/lib/business/prices";
import { getPriceList } from "@/lib/business/prices-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.prices" });
  return { title: t("title"), robots: { index: false } };
}

async function Results({ locale, filters }: { locale: Locale; filters: PriceFilters }) {
  const result = await getPriceList(locale, filters);
  if (result.state === "error") return <PricesError filters={filters} />;
  if (result.rows.length === 0) return <PricesEmpty filters={filters} />;
  return <PricesResults list={result} filters={filters} />;
}

/**
 * "Price list" (designs business-prices 00, 01): the owner's properties, searchable by name,
 * newest or oldest first; each card expands to its units' day price, 7-day promotion and deposit,
 * with a link to "edit prices". Guarded by ../../layout.tsx.
 */
export default async function BusinessPricesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const filters = parsePriceFilters(await searchParams);
  const t = await getTranslations("web.business.prices");

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeading title={t("title")} trail={[{ label: t("title") }]} />
      <PricesToolbar filters={filters} />
      <Suspense key={pricesHref(filters)} fallback={<BookingsSkeleton />}>
        <Results locale={locale} filters={filters} />
      </Suspense>
    </div>
  );
}
