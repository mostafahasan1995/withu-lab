import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DealDialog } from "@/components/business/pricing/promo-dialogs";
import {
  PromoCard,
  PromoDeleteDialog,
  PromoError,
  PromoNoticeBanner,
  PromoPageHeader,
  PromoToolbar,
} from "@/components/business/pricing/promo-list";
import { DealsTable } from "@/components/business/pricing/promo-tables";
import { getDealUnits } from "@/lib/business/promos-data";
import { parsePromoDialog, parsePromoFilters, parsePromoNotice } from "@/lib/business/promos";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("deals"), robots: { index: false } };
}

/**
 * The owner's deals (design business-deals): one row per day-rented unit that can get a deal
 * (backend `deal/units`), with its running deal: number, unit and deal price, the time left
 * until it ends (noon), "add deal price", the approval switch (the deal on or off) and edit /
 * delete. Tabs: units whose deal is on / the others. Guarded by the business layout.
 */
export default async function BusinessDealsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parsePromoFilters("deals", query);
  const notice = parsePromoNotice(query);
  const dialog = parsePromoDialog("deals", query);
  const result = await getDealUnits(locale, filters);
  // The timers start from the server's clock; the browser keeps them ticking.
  // eslint-disable-next-line react-hooks/purity -- a server render reads the time once
  const now = Date.now();
  const priceRow =
    dialog?.type === "deal" && result.state === "ok"
      ? (result.rows.find((row) => row.unitId === dialog.unitId) ?? null)
      : null;

  return (
    <div className="group/promos mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PromoPageHeader kind="deals" />
      {notice ? <PromoNoticeBanner kind="deals" notice={notice} /> : null}
      <PromoToolbar kind="deals" filters={filters} bulk={false} />
      {result.state === "error" ? (
        <PromoError kind="deals" filters={filters} />
      ) : (
        <PromoCard kind="deals" list={result} filters={filters}>
          <DealsTable list={result} filters={filters} now={now} />
        </PromoCard>
      )}
      {priceRow ? <DealDialog filters={filters} row={priceRow} /> : null}
      {dialog?.type === "delete" ? (
        <PromoDeleteDialog kind="deals" ids={dialog.ids} filters={filters} />
      ) : null}
    </div>
  );
}
