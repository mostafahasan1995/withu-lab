import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BankDialog } from "@/components/business/bank-accounts/bank-dialog";
import {
  BankCard,
  BankDeleteDialog,
  BankError,
  BankNoticeBanner,
  BankToolbar,
} from "@/components/business/bank-accounts/bank-list";
import { ListHeader } from "@/components/business/customers/list-parts";
import {
  bankListHref,
  parseBankDialog,
  parseBankFilters,
  parseBankNotice,
} from "@/lib/business/bank-accounts";
import {
  getBankAccount,
  getBankAccounts,
  getChartOptions,
} from "@/lib/business/bank-accounts-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.bankAccounts" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner's bank accounts (design business-bank-accounts 0-3): search, columns, pages, and the
 * add / edit / delete dialogs. Every choice is a URL search param (src/lib/business/bank-accounts.ts).
 * Guarded by the business layout.
 */
export default async function BusinessBankAccountsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseBankFilters(query);
  const notice = parseBankNotice(query);
  const dialog = parseBankDialog(query);
  const t = await getTranslations("web.business.bankAccounts");
  const formOpen = dialog?.type === "add" || dialog?.type === "edit";
  const [result, editing, transferOptions, networkOptions] = await Promise.all([
    getBankAccounts(locale, filters),
    dialog?.type === "edit" ? getBankAccount(locale, dialog.id) : null,
    formOpen ? getChartOptions(locale, "bank_account") : [],
    formOpen ? getChartOptions(locale, "network_account") : [],
  ]);
  const options = { transfer: transferOptions, network: networkOptions };

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ListHeader title={t("title")} crumbs={[{ label: t("title") }]} />
      {notice ? <BankNoticeBanner notice={notice} /> : null}
      {editing && editing.state !== "ok" ? <BankNoticeBanner notice="not_found" /> : null}
      <BankToolbar filters={filters} />
      {result.state === "error" ? (
        <BankError filters={filters} />
      ) : (
        <BankCard list={result} filters={filters} />
      )}
      {dialog?.type === "add" ? (
        <BankDialog record={null} options={options} closeHref={bankListHref(filters)} />
      ) : null}
      {editing?.state === "ok" ? (
        <BankDialog record={editing.record} options={options} closeHref={bankListHref(filters)} />
      ) : null}
      {dialog?.type === "delete" ? <BankDeleteDialog id={dialog.id} filters={filters} /> : null}
    </div>
  );
}
