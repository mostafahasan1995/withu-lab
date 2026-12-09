import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MyReviewsCard, MyReviewsError, MyReviewsToolbar } from "@/components/account/my-reviews";
import { ListHeader } from "@/components/business/customers/list-parts";
import { getMyReviews } from "@/lib/account/data";
import { parseMyReviewFilters } from "@/lib/account/reviews";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.userDashboard.nav" });
  return { title: t("reviews"), robots: { index: false } };
}

/**
 * "تقييماتي" (design user-dashboard 10): the reviews the user wrote, with search, columns and
 * pages. Every choice is a URL search param (src/lib/account/reviews.ts).
 */
export default async function MyReviewsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const filters = parseMyReviewFilters(await searchParams);
  const t = await getTranslations("web.userDashboard.reviews");
  const result = await getMyReviews(locale, filters);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ListHeader title={t("title")} crumbs={[{ label: t("title") }]} />
      <MyReviewsToolbar filters={filters} />
      {result.state === "error" ? (
        <MyReviewsError filters={filters} />
      ) : (
        <MyReviewsCard list={result} filters={filters} />
      )}
    </div>
  );
}
