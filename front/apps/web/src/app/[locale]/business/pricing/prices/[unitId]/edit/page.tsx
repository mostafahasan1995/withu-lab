import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChevronEndIcon } from "@/components/business/icons";
import { PageHeading } from "@/components/business/bookings/page-heading";
import { PriceEditForm } from "@/components/business/prices/price-edit-form";
import { PricesError } from "@/components/business/prices/prices-list";
import { Link } from "@/i18n/navigation";
import { noPriceFilters, pricesPath } from "@/lib/business/prices";
import { getUnitPrices } from "@/lib/business/prices-data";
import type { SearchParams } from "@/lib/business/query";

type Props = {
  params: Promise<{ locale: string; unitId: string }>;
  searchParams: Promise<SearchParams>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.prices.edit" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * "Edit prices" of one unit (designs business-prices 02, 03). Another owner's unit is a 404
 * (the backend answers 404). Guarded by ../../../../layout.tsx.
 */
export default async function EditUnitPricesPage({ params, searchParams }: Props) {
  const { locale, unitId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const saved = (await searchParams).saved === "1";
  const result = await getUnitPrices(locale, unitId);
  if (result.state === "not_found") notFound();
  const t = await getTranslations("web.business.prices");

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PageHeading
        title={t("edit.title")}
        trail={[{ label: t("title"), href: pricesPath }, { label: t("edit.title") }]}
        back={
          <Link
            href={pricesPath}
            aria-label={t("edit.back")}
            className="flex size-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronEndIcon className="size-4 ltr:rotate-180" />
          </Link>
        }
      />
      {result.state === "ok" ? (
        <>
          <p className="-mt-3 text-sm text-muted-foreground" data-unit-title="true">
            {t("edit.unit", { name: result.prices.title })}
          </p>
          <PriceEditForm
            key={JSON.stringify(result.prices.form)}
            prices={result.prices}
            saved={saved}
          />
        </>
      ) : (
        <PricesError filters={noPriceFilters} />
      )}
    </div>
  );
}
