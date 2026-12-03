import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CustomerDialog } from "@/components/business/customers/customer-dialog";
import {
  CustomerDeleteDialog,
  CustomersCard,
  CustomersError,
  CustomersNotice,
  CustomersToolbar,
} from "@/components/business/customers/customers-list";
import { ListHeader } from "@/components/business/customers/list-parts";
import {
  parseCustomerDialog,
  parseCustomerFilters,
  parseCustomerNotice,
} from "@/lib/business/customers";
import { getCustomer, getCustomers } from "@/lib/business/customers-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("customers"), robots: { index: false } };
}

/**
 * The owner's customers (design business-customers 04): search, columns, pages, and the
 * add / edit / delete dialogs (00-02). Every choice is a URL search param (see
 * src/lib/business/customers.ts). Guarded by the business layout.
 */
export default async function BusinessCustomersPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseCustomerFilters(query);
  const notice = parseCustomerNotice(query);
  const dialog = parseCustomerDialog(query);
  const t = await getTranslations("web.business");
  const [result, editing] = await Promise.all([
    getCustomers(locale, filters),
    dialog?.type === "edit" ? getCustomer(locale, dialog.id) : null,
  ]);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ListHeader title={t("nav.customers")} crumbs={[{ label: t("nav.customers") }]} />
      {notice ? <CustomersNotice notice={notice} /> : null}
      {editing && editing.state !== "ok" ? <CustomersNotice notice="not_found" /> : null}
      <CustomersToolbar filters={filters} />
      {result.state === "error" ? (
        <CustomersError filters={filters} />
      ) : (
        <CustomersCard list={result} filters={filters} />
      )}
      {dialog?.type === "add" ? <CustomerDialog filters={filters} record={null} /> : null}
      {editing?.state === "ok" ? (
        <CustomerDialog filters={filters} record={editing.customer.record} />
      ) : null}
      {dialog?.type === "delete" ? <CustomerDeleteDialog id={dialog.id} filters={filters} /> : null}
    </div>
  );
}
