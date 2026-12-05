import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  CustodyDetailsView,
  CustodyMissing,
} from "@/components/business/entries-custody/custody-details";
import { getCustody } from "@/lib/business/entries-custody-data";

type Props = { params: Promise<{ locale: string; custodyId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({
    locale,
    namespace: "web.business.entriesCustody.custody.details",
  });
  return { title: t("title"), robots: { index: false } };
}

/**
 * One custody of the owner (design business-custody 03): custody and employee information and
 * its items. Another owner's or an unknown id shows "not found". Guarded by the business layout.
 */
export default async function BusinessCustodyDetailsPage({ params }: Props) {
  const { locale, custodyId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const result = await getCustody(locale, custodyId);
  return result.state === "ok" ? (
    <CustodyDetailsView custody={result.custody} />
  ) : (
    <CustodyMissing state={result.state} />
  );
}
