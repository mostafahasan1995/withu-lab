import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  InvoicesCard,
  InvoicesError,
  InvoicesNotice,
  InvoicesToolbar,
} from "@/components/business/purchases/invoice-list";
import { PageHeader } from "@/components/business/purchases/list-parts";
import { ReturnedDialog } from "@/components/business/purchases/returned-dialog";
import {
  PURCHASES_PATH,
  parseAddDialog,
  parseInvoiceFilters,
  parseInvoiceNotice,
} from "@/lib/business/purchases";
import { getInvoices, getParentOptions, getPurchaseLookups } from "@/lib/business/purchases-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.purchases.returned" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * Returned purchase invoices (design business-purchases 01) and their add dialog (02, `?add=1`).
 */
export default async function ReturnedInvoicesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseInvoiceFilters(query);
  const notice = parseInvoiceNotice(query);
  const adding = parseAddDialog(query);
  const t = await getTranslations("web.business.purchases");
  const [result, lookups, parents] = await Promise.all([
    getInvoices(locale, "returned", filters),
    adding ? getPurchaseLookups(locale) : null,
    adding ? getParentOptions(locale) : [],
  ]);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeader
        title={t("returned.title")}
        parent={{ label: t("parent"), href: PURCHASES_PATH }}
      />
      {notice ? <InvoicesNotice kind="returned" notice={notice} filters={filters} /> : null}
      <InvoicesToolbar
        kind="returned"
        filters={filters}
        rows={result.state === "ok" ? result.rows : []}
      />
      {result.state === "error" ? (
        <InvoicesError kind="returned" filters={filters} />
      ) : (
        <InvoicesCard kind="returned" list={result} filters={filters} />
      )}
      {adding ? <ReturnedDialog filters={filters} lookups={lookups} parents={parents} /> : null}
    </div>
  );
}
