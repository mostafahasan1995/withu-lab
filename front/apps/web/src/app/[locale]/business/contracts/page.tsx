import { isLocale, type Locale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  ContractNoticeBanner,
  ContractsError,
  ContractsTable,
  ContractsToolbar,
  DeleteDialog,
} from "@/components/business/contracts/contracts-list";
import { ContractPageHeader } from "@/components/business/contracts/page-header";
import {
  parseContractFilters,
  parseContractNotice,
  parseDeleteParam,
  type ContractFilters,
} from "@/lib/business/contracts";
import { getContracts } from "@/lib/business/contracts-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("contracts"), robots: { index: false } };
}

async function Results({ locale, filters }: { locale: Locale; filters: ContractFilters }) {
  const result = await getContracts(locale, filters);
  if (result.state === "error") return <ContractsError filters={filters} />;
  return <ContractsTable list={result} filters={filters} />;
}

/**
 * The owner's rental contract templates: status tabs, search by number, sort, columns, pages,
 * a status switch per row and edit / delete. Every choice is a URL search param, so the page
 * renders on the server and works without JavaScript (the delete dialog is `?delete=`).
 * Guarded by ../layout.tsx.
 */
export default async function BusinessContractsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseContractFilters(query);
  const notice = parseContractNotice(query);
  const remove = parseDeleteParam(query);
  const t = await getTranslations("web.business.contracts");

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ContractPageHeader title={t("title")} />
      {notice ? <ContractNoticeBanner notice={notice} /> : null}
      <ContractsToolbar filters={filters} />
      <Results locale={locale} filters={filters} />
      {remove ? <DeleteDialog id={remove} filters={filters} /> : null}
    </div>
  );
}
