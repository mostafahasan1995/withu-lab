import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { JournalListPage } from "@/components/business/entries-custody/journal-page";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({
    locale,
    namespace: "web.business.entriesCustody.journalEntries",
  });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner's manual journal entries (design business-journal-entries 00): search, columns,
 * pages, print / Excel / copy and the delete dialog. Guarded by the business layout.
 */
export default async function BusinessJournalEntriesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  return <JournalListPage locale={locale} query={await searchParams} />;
}
