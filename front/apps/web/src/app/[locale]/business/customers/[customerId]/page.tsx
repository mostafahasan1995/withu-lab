import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CustomerDetails } from "@/components/business/customers/customer-details";
import { ListError, ListHeader } from "@/components/business/customers/list-parts";
import { customerHref, customersHref } from "@/lib/business/customers";
import { getCustomer } from "@/lib/business/customers-data";
import type { SearchParams } from "@/lib/business/query";

type Props = {
  params: Promise<{ locale: string; customerId: string }>;
  searchParams: Promise<SearchParams>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("customer"), robots: { index: false } };
}

/** One customer (design business-customers 03): `customerId` is the tenant account id. */
export default async function BusinessCustomerPage({ params, searchParams }: Props) {
  const { locale, customerId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const pageText = Array.isArray(query.page) ? query.page[0] : query.page;
  const page = Math.max(1, Number.parseInt(pageText ?? "1", 10) || 1);
  const t = await getTranslations("web.business");
  const result = await getCustomer(locale, customerId);
  if (result.state === "not_found") notFound();

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <ListHeader
        title={t("customers.details.title")}
        back={{ href: customersHref, label: t("customers.details.back") }}
        crumbs={[
          { label: t("customers.details.list"), href: customersHref },
          { label: t("customers.details.title") },
        ]}
      />
      {result.state === "ok" ? (
        <CustomerDetails customer={result.customer} page={page} />
      ) : (
        <ListError title={t("customers.details.error")} retryHref={customerHref(customerId)} />
      )}
    </div>
  );
}
