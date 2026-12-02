import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { PromoValues } from "@/lib/business/promo-forms";
import type { CouponRow, DealRow, OfferRow, UnitOption } from "@/lib/business/promo-rows";
import { promoHref, type PromoFilters, type PromoKind } from "@/lib/business/promos";
import { PromoDialogHeader, PromoForm } from "./promo-form";
import { PromoOverlay } from "./promo-list";

/** The add / edit dialogs over a list (`?add=1`, `?edit=<id>`, deals: `?deal=<unit id>`). */

/** The field that gets the focus when the dialog opens (ids of ./promo-form.tsx). */
const firstFieldId = (kind: PromoKind) => (kind === "deals" ? "promo-price" : "promo-name");

function Shell({
  kind,
  filters,
  title,
  subtitle,
  editing,
  children,
}: {
  kind: PromoKind;
  filters: PromoFilters;
  title: string;
  subtitle: string;
  editing: boolean;
  children: ReactNode;
}) {
  const closeHref = promoHref(kind, filters);
  const titleId = `${kind}-dialog-title`;
  return (
    <PromoOverlay closeHref={closeHref} focusId={firstFieldId(kind)} dialog={`${kind}-form`}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-xl flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <PromoDialogHeader
          titleId={titleId}
          title={title}
          subtitle={subtitle}
          editing={editing}
          closeHref={closeHref}
        />
        {children}
      </div>
    </PromoOverlay>
  );
}

const amountText = (value: number | null) => (value === null ? "" : String(value));

export function couponValues(row: CouponRow | null): PromoValues {
  if (!row) return { type: "fixed" };
  return {
    name: row.name,
    code: row.code,
    usage: String(row.usage),
    from: row.from ?? "",
    to: row.to ?? "",
    type: row.type,
    value: amountText(row.value),
  };
}

export function offerValues(row: OfferRow | null): PromoValues {
  if (!row) return { type: "fixed", unitId: "" };
  return {
    name: row.name,
    usage: String(row.usage),
    unitId: row.unitId ?? "",
    from: row.from ?? "",
    to: row.to ?? "",
    type: row.type,
    value: amountText(row.value),
  };
}

/** Add coupon (design 02) or edit one (03; the code cannot change). */
export function CouponDialog({ filters, row }: { filters: PromoFilters; row: CouponRow | null }) {
  const t = useTranslations("web.business.pricing.coupons.dialog");
  const editing = row !== null;
  return (
    <Shell
      kind="coupons"
      filters={filters}
      editing={editing}
      title={editing ? t("editTitle") : t("addTitle")}
      subtitle={editing ? t("editBody") : t("addBody")}
    >
      <PromoForm
        kind="coupons"
        id={row?.id}
        initial={couponValues(row)}
        back={promoHref("coupons", filters)}
      />
    </Shell>
  );
}

/** Add offer (design 02) or edit one (03). */
export function OfferDialog({
  filters,
  row,
  units,
}: {
  filters: PromoFilters;
  row: OfferRow | null;
  units: UnitOption[];
}) {
  const t = useTranslations("web.business.pricing.offers.dialog");
  const editing = row !== null;
  // An offer's unit stays in the list even if the units call left it out.
  const options =
    row?.unitId && !units.some((u) => u.id === row.unitId)
      ? [...units, { id: row.unitId, title: row.unitName ?? row.unitId }]
      : units;
  return (
    <Shell
      kind="offers"
      filters={filters}
      editing={editing}
      title={editing ? t("editTitle") : t("addTitle")}
      subtitle={editing ? t("editBody") : t("addBody")}
    >
      <PromoForm
        kind="offers"
        id={row?.id}
        initial={offerValues(row)}
        units={options}
        back={promoHref("offers", filters)}
      />
    </Shell>
  );
}

/** "Create deal" (design 01): the deal price of a unit; edits the running deal's price. */
export function DealDialog({ filters, row }: { filters: PromoFilters; row: DealRow }) {
  const t = useTranslations("web.business.pricing.deals.dialog");
  const editing = row.deal !== null;
  return (
    <Shell
      kind="deals"
      filters={filters}
      editing={editing}
      title={editing ? t("editTitle") : t("addTitle")}
      subtitle={editing ? t("editBody") : t("addBody")}
    >
      <PromoForm
        kind="deals"
        id={row.deal?.id}
        initial={{ price: amountText(row.deal?.price ?? null) }}
        unitId={row.unitId}
        unitName={row.unitName}
        unitPrice={row.price}
        back={promoHref("deals", filters)}
      />
    </Shell>
  );
}
