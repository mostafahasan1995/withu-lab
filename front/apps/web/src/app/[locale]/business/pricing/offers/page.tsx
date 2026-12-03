import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { OfferDialog } from "@/components/business/pricing/promo-dialogs";
import {
  PromoCard,
  PromoDeleteDialog,
  PromoError,
  PromoNoticeBanner,
  PromoPageHeader,
  PromoToolbar,
} from "@/components/business/pricing/promo-list";
import { OffersTable } from "@/components/business/pricing/promo-tables";
import { getOfferUnits, getOffers } from "@/lib/business/promos-data";
import { parsePromoDialog, parsePromoFilters, parsePromoNotice } from "@/lib/business/promos";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("offers"), robots: { index: false } };
}

/**
 * The owner's offers on units (design business-offers): status tabs, search by offer number,
 * sort, columns, pages, a status switch per row, bulk delete, and the add / edit / delete
 * dialogs (the unit list is read only while the add / edit dialog is open).
 * Every choice is a URL search param (see src/lib/business/promos.ts). Guarded by the
 * business layout.
 */
export default async function BusinessOffersPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parsePromoFilters("offers", query);
  const notice = parsePromoNotice(query);
  const dialog = parsePromoDialog("offers", query);
  const t = await getTranslations("web.business.pricing.offers");
  const formOpen = dialog?.type === "add" || dialog?.type === "edit";
  const [result, units] = await Promise.all([
    getOffers(locale, filters),
    formOpen ? getOfferUnits(locale) : Promise.resolve([]),
  ]);
  const editRow =
    dialog?.type === "edit" && result.state === "ok"
      ? (result.rows.find((row) => row.id === dialog.id) ?? null)
      : null;

  return (
    <div className="group/promos mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PromoPageHeader kind="offers" />
      {notice ? <PromoNoticeBanner kind="offers" notice={notice} /> : null}
      <PromoToolbar kind="offers" filters={filters} addLabel={t("add")} bulk />
      {result.state === "error" ? (
        <PromoError kind="offers" filters={filters} />
      ) : (
        <PromoCard kind="offers" list={result} filters={filters} addLabel={t("add")}>
          <OffersTable list={result} filters={filters} />
        </PromoCard>
      )}
      {dialog?.type === "add" ? <OfferDialog filters={filters} row={null} units={units} /> : null}
      {editRow ? <OfferDialog filters={filters} row={editRow} units={units} /> : null}
      {dialog?.type === "delete" ? (
        <PromoDeleteDialog kind="offers" ids={dialog.ids} filters={filters} />
      ) : null}
    </div>
  );
}
