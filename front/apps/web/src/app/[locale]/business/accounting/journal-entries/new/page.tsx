import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { JournalForm } from "@/components/business/entries-custody/journal-form";
import { EcSubPageHeader } from "@/components/business/entries-custody/list-parts";
import { getAccountOptions, getCostCenterOptions } from "@/lib/business/entries-custody-data";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({
    locale,
    namespace: "web.business.entriesCustody.journalEntries.form",
  });
  return { title: t("title"), robots: { index: false } };
}

/**
 * Add a manual journal entry (design business-journal-entries 01): the owner's chart of
 * accounts and cost centers fill the line selects; POST journals through the form's server
 * action. Guarded by the business layout.
 */
export default async function NewJournalEntryPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("web.business.entriesCustody.journalEntries.form");
  const [accounts, costCenters] = await Promise.all([
    getAccountOptions(locale),
    getCostCenterOptions(locale),
  ]);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-ec-page="newJournalEntry">
      <EcSubPageHeader kind="journalEntries" title={t("title")} />
      {accounts ? (
        <JournalForm accounts={accounts} costCenters={costCenters} />
      ) : (
        <p
          role="alert"
          data-state="error"
          className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive"
        >
          {t("noAccounts")}
        </p>
      )}
    </div>
  );
}
