import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListHeader } from "@/components/business/customers/list-parts";
import {
  ReviewDialog,
  ReviewsCard,
  ReviewsError,
  ReviewsToolbar,
} from "@/components/business/reviews/reviews-list";
import { getOfferUnits } from "@/lib/business/promos-data";
import type { SearchParams } from "@/lib/business/query";
import { parseReviewFilters, parseReviewView } from "@/lib/business/reviews";
import { getUnitReviews } from "@/lib/business/reviews-data";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("unitReviews"), robots: { index: false } };
}

/**
 * Reviews of the owner's units (design business-reviews 01, scores dialog 00). Every choice
 * is a URL search param (see src/lib/business/reviews.ts). Guarded by the business layout.
 */
export default async function BusinessUnitReviewsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseReviewFilters(query);
  const view = parseReviewView(query);
  const t = await getTranslations("web.business.nav");
  const [result, units] = await Promise.all([
    getUnitReviews(locale, filters),
    getOfferUnits(locale),
  ]);
  const viewed =
    view && result.state === "ok" ? (result.rows.find((row) => row.id === view) ?? null) : null;

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ListHeader
        title={t("unitReviews")}
        crumbs={[{ label: t("reviews") }, { label: t("unitReviews") }]}
      />
      <ReviewsToolbar filters={filters} units={units} />
      {result.state === "error" ? (
        <ReviewsError filters={filters} />
      ) : (
        <ReviewsCard list={result} filters={filters} />
      )}
      {viewed ? <ReviewDialog row={viewed} filters={filters} /> : null}
    </div>
  );
}
