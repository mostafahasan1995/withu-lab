import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  InvoiceDeleteDialog,
  InvoicesCard,
  InvoicesError,
  InvoicesNotice,
  InvoicesToolbar,
} from "@/components/business/purchases/invoice-list";
import { PageHeader } from "@/components/business/purchases/list-parts";
import {
  parseDeleteDialog,
  parseInvoiceFilters,
  parseInvoiceNotice,
} from "@/lib/business/purchases";
import { getInvoices } from "@/lib/business/purchases-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.purchases" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The owner's purchase invoices (design business-purchases 00): search, columns, add (the add
 * page), the returned invoices, the ⋮ menus (print / Excel / copy; edit / delete per invoice),
 * the delete dialog (`?delete=<id>`) and pages. Filters are URL search params (see
 * src/lib/business/purchases.ts). Guarded by the business layout.
 */
export default async function PurchasesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseInvoiceFilters(query);
  const notice = parseInvoiceNotice(query);
  const deleting = parseDeleteDialog(query);
  const t = await getTranslations("web.business.purchases");
  const result = await getInvoices(locale, "purchases", filters);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeader title={t("title")} />
      {notice ? <InvoicesNotice kind="purchases" notice={notice} filters={filters} /> : null}
      <InvoicesToolbar
        kind="purchases"
        filters={filters}
        rows={result.state === "ok" ? result.rows : []}
      />
      {result.state === "error" ? (
        <InvoicesError kind="purchases" filters={filters} />
      ) : (
        <InvoicesCard kind="purchases" list={result} filters={filters} />
      )}
      {deleting ? <InvoiceDeleteDialog id={deleting} filters={filters} /> : null}
    </div>
  );
}
