import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ListHeader } from "@/components/business/customers/list-parts";
import { ExperienceReviewsCard } from "@/components/business/reviews/reviews-list";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("experienceReviews"), robots: { index: false } };
}

/**
 * "تقييم التجارب" of the reviews group. The backend has no reviews of experiences yet (guests
 * can only review units), so the page shows the list's empty state; no sample data.
 */
export default async function BusinessExperienceReviewsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.nav");
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ListHeader
        title={t("experienceReviews")}
        crumbs={[{ label: t("reviews") }, { label: t("experienceReviews") }]}
      />
      <ExperienceReviewsCard />
    </div>
  );
}
