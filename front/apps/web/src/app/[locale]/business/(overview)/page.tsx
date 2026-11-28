import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { OverviewView } from "@/components/business/overview/overview-view";
import { getOverview, today } from "@/lib/business/data";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("overview"), robots: { index: false } };
}

/**
 * Business overview: key figures, recent bookings and quick links. Guarded by ../layout.tsx.
 * The (overview) group keeps its loading.tsx to this page, so the other business pages (and
 * their no-JavaScript forms) are not behind a streamed fallback.
 */
export default async function BusinessOverviewPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const day = today();
  return <OverviewView data={await getOverview(locale, day)} today={day} />;
}
