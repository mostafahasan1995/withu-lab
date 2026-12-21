import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { JournalEasyDialog } from "@/components/business/journals/journal-easy-dialog";
import {
  JournalsEasyCard,
  JournalsEasyError,
  JournalsEasyNotice,
  JournalsEasyToolbar,
} from "@/components/business/journals/journals-easy-list";
import { PageHeader } from "@/components/business/purchases/list-parts";
import { getAccountOptions } from "@/lib/business/entries-custody-data";
import {
  getEasyTypes,
  getJournalEasy,
  getJournalsEasy,
} from "@/lib/business/journals-easy-data";
import {
  parseEasyDialog,
  parseEasyFilters,
  parseEasyNotice,
} from "@/lib/business/journals-easy";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.entriesCustody.journalsEasy" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner's easy journals (design A24 السهلة): search, columns, add / edit dialog, the ⋮ export
 * menu and pages. Every choice is a URL search param (src/lib/business/journals-easy.ts). Guarded
 * by the business layout.
 */
export default async function JournalsEasyPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseEasyFilters(query);
  const notice = parseEasyNotice(query);
  const dialog = parseEasyDialog(query);
  const t = await getTranslations("web.business.entriesCustody.journalsEasy");
  const result = await getJournalsEasy(locale, filters);
  const open = dialog?.type === "add" || dialog?.type === "edit";
  const editing = dialog?.type === "edit";
  // The dialog's selects need the types and the chart of accounts; only fetched when it is open.
  const [types, accounts] = open
    ? await Promise.all([getEasyTypes(locale), getAccountOptions(locale)])
    : [[], null];
  const edited = editing
    ? ((result.state === "ok" ? result.rows.find((row) => row.id === dialog.id) : undefined) ??
      (await getJournalEasy(locale, dialog.id)))
    : null;

  return (
    <div className="group/journals-easy mx-auto flex max-w-[81rem] flex-col gap-6">
      <PageHeader title={t("title")} />
      {notice ? <JournalsEasyNotice notice={notice} filters={filters} /> : null}
      <JournalsEasyToolbar filters={filters} rows={result.state === "ok" ? result.rows : []} />
      {result.state === "error" ? (
        <JournalsEasyError filters={filters} />
      ) : (
        <JournalsEasyCard list={result} filters={filters} />
      )}
      {open ? (
        <JournalEasyDialog
          filters={filters}
          editing={editing}
          row={edited}
          types={types}
          accounts={accounts ?? []}
        />
      ) : null}
    </div>
  );
}
