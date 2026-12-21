import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListHeader } from "@/components/business/customers/list-parts";
import {
  FacilityReviewDialog,
  FacilityReviewsCard,
  FacilityReviewsError,
  FacilitySummary,
  FacilityToolbar,
} from "@/components/business/reviews/facility-reviews";
import type { SearchParams } from "@/lib/business/query";
import {
  filterFacilityRows,
  parseFacilityFilters,
  parseReviewView,
  REVIEWS_PER_PAGE,
} from "@/lib/business/reviews";
import { getFacilityReviews } from "@/lib/business/reviews-data";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("facilityReviews"), robots: { index: false } };
}

/**
 * Reviews of the business itself ("تقييم المنشأة", design business-reviews 01, dialog 02): an
 * average card on top, then the list. The backend sends the whole list, so search and paging are
 * applied here. Every choice is a URL search param (see src/lib/business/reviews.ts). View only.
 */
export default async function BusinessFacilityReviewsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseFacilityFilters(query);
  const view = parseReviewView(query);
  const t = await getTranslations("web.business.nav");
  const result = await getFacilityReviews(locale);

  if (result.state === "error") {
    return (
      <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
        <ListHeader
          title={t("facilityReviews")}
          crumbs={[{ label: t("reviews") }, { label: t("facilityReviews") }]}
        />
        <FacilityToolbar filters={filters} />
        <FacilityReviewsError filters={filters} />
      </div>
    );
  }

  const matched = filterFacilityRows(result.rows, filters.search);
  const lastPage = Math.max(1, Math.ceil(matched.length / REVIEWS_PER_PAGE));
  const page = Math.min(filters.page, lastPage);
  const rows = matched.slice((page - 1) * REVIEWS_PER_PAGE, page * REVIEWS_PER_PAGE);
  const viewed = view ? (result.rows.find((row) => row.id === view) ?? null) : null;

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ListHeader
        title={t("facilityReviews")}
        crumbs={[{ label: t("reviews") }, { label: t("facilityReviews") }]}
      />
      <FacilityToolbar filters={filters} />
      <FacilitySummary average={result.average} count={result.count} />
      <FacilityReviewsCard
        rows={rows}
        total={matched.length}
        filters={filters}
        page={page}
        lastPage={lastPage}
      />
      {viewed ? <FacilityReviewDialog row={viewed} filters={filters} /> : null}
    </div>
  );
}
