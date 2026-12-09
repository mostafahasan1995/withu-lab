import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CouponDialog } from "@/components/business/pricing/promo-dialogs";
import {
  PromoCard,
  PromoDeleteDialog,
  PromoError,
  PromoNoticeBanner,
  PromoPageHeader,
  PromoToolbar,
} from "@/components/business/pricing/promo-list";
import { CouponsTable } from "@/components/business/pricing/promo-tables";
import { getCoupons } from "@/lib/business/promos-data";
import { parsePromoDialog, parsePromoFilters, parsePromoNotice } from "@/lib/business/promos";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("coupons"), robots: { index: false } };
}

/**
 * The owner's discount codes (design business-coupons): status tabs, search by code, sort,
 * columns, pages, a status switch per row, bulk delete, and the add / edit / delete dialogs.
 * Every choice is a URL search param (see src/lib/business/promos.ts). Guarded by the
 * business layout.
 */
export default async function BusinessCouponsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parsePromoFilters("coupons", query);
  const notice = parsePromoNotice(query);
  const dialog = parsePromoDialog("coupons", query);
  const t = await getTranslations("web.business.pricing.coupons");
  const result = await getCoupons(locale, filters);
  const editRow =
    dialog?.type === "edit" && result.state === "ok"
      ? (result.rows.find((row) => row.id === dialog.id) ?? null)
      : null;

  return (
    <div className="group/promos mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PromoPageHeader kind="coupons" />
      {notice ? <PromoNoticeBanner kind="coupons" notice={notice} /> : null}
      <PromoToolbar kind="coupons" filters={filters} addLabel={t("add")} bulk />
      {result.state === "error" ? (
        <PromoError kind="coupons" filters={filters} />
      ) : (
        <PromoCard kind="coupons" list={result} filters={filters} addLabel={t("add")}>
          <CouponsTable list={result} filters={filters} />
        </PromoCard>
      )}
      {dialog?.type === "add" ? <CouponDialog filters={filters} row={null} /> : null}
      {editRow ? <CouponDialog filters={filters} row={editRow} /> : null}
      {dialog?.type === "delete" ? (
        <PromoDeleteDialog kind="coupons" ids={dialog.ids} filters={filters} />
      ) : null}
    </div>
  );
}
