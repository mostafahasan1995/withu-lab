import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import type { CouponRow, DealRow, OfferRow } from "@/lib/business/promo-rows";
import {
  promoHref,
  type PromoColumn,
  type PromoFilters,
  type PromoKind,
  type PromoPage,
} from "@/lib/business/promos";
import { DealTimer } from "./deal-timer";
import {
  bodyCell,
  DayText,
  headCell,
  NumberCell,
  RowCheck,
  RowMenu,
  ValueText,
} from "./promo-list";
import { PromoSwitch } from "./promo-switch";
import { SelectAll } from "./select-all";

/** One column of a list: its key (for "Columns"), header and cell. */
type Column<Row> = {
  key: PromoColumn;
  cell: (row: Row) => ReactNode;
  strong?: boolean;
  /** Free text (names): wraps, so the table keeps inside its card. */
  wrap?: boolean;
};

/**
 * A list table: optional select column, the shown columns, and the row menu. Columns hidden
 * with "Columns" are left out.
 */
function PromoTable<Row>({
  kind,
  rows,
  filters,
  columns,
  rowKey,
  select,
  menu,
  minWidth,
}: {
  kind: PromoKind;
  rows: Row[];
  filters: PromoFilters;
  columns: Column<Row>[];
  rowKey: (row: Row) => string;
  /** Label of a row's checkbox (bulk delete); none without the select column. */
  select?: (row: Row) => { id: string; label: string };
  menu: (row: Row) => ReactNode;
  minWidth: string;
}) {
  const t = useTranslations("web.business.pricing");
  const shown = columns.filter((column) => !filters.hide.includes(column.key));
  return (
    <table className={cn("w-full border-collapse", minWidth)}>
      <thead className="bg-muted">
        <tr>
          {select ? (
            <th scope="col" className={cn(headCell, "w-10 ps-5 lg:ps-6")}>
              <SelectAll kind={kind} label={t("common.selectAll")} />
            </th>
          ) : null}
          {shown.map((column, i) => (
            <th
              key={column.key}
              scope="col"
              className={cn(headCell, i === 0 && !select && "ps-5 lg:ps-6")}
            >
              {t(`${kind}.columns.${column.key}`)}
            </th>
          ))}
          <th scope="col" className={cn(headCell, "w-16 pe-5 lg:pe-6")}>
            {t("common.columns.actions")}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const check = select?.(row);
          return (
            <tr
              key={rowKey(row)}
              data-row={rowKey(row)}
              className="border-b border-border last:border-b-0"
            >
              {check ? (
                <td className={cn(bodyCell, "ps-5 lg:ps-6")}>
                  <RowCheck kind={kind} id={check.id} label={check.label} />
                </td>
              ) : null}
              {shown.map((column, i) => (
                <td
                  key={column.key}
                  data-cell={column.key}
                  className={cn(
                    bodyCell,
                    column.strong && "font-medium text-foreground",
                    column.wrap && "min-w-28 max-w-56 whitespace-normal break-words",
                    i === 0 && !select && "ps-5 lg:ps-6",
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
              <td className={cn(bodyCell, "pe-5 lg:pe-6")}>{menu(row)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Coupons (design business-coupons 00-01). */
export function CouponsTable({
  list,
  filters,
}: {
  list: PromoPage<CouponRow>;
  filters: PromoFilters;
}) {
  const t = useTranslations("web.business.pricing.coupons");
  const back = promoHref("coupons", filters);
  const columns: Column<CouponRow>[] = [
    { key: "number", cell: (r) => <NumberCell number={r.number} /> },
    { key: "name", cell: (r) => r.name, strong: true, wrap: true },
    { key: "code", cell: (r) => <span dir="ltr">{r.code}</span> },
    { key: "usage", cell: (r) => r.usage },
    { key: "remaining", cell: (r) => r.remaining },
    { key: "value", cell: (r) => <ValueText value={r.value} type={r.type} /> },
    { key: "from", cell: (r) => <DayText day={r.from} /> },
    { key: "to", cell: (r) => <DayText day={r.to} /> },
    {
      key: "status",
      cell: (r) => (
        <PromoSwitch
          kind="coupons"
          id={r.id}
          active={r.active}
          back={back}
          label={t("statusSwitch", { name: r.name })}
        />
      ),
    },
  ];
  return (
    <PromoTable
      kind="coupons"
      rows={list.rows}
      filters={filters}
      columns={columns}
      rowKey={(r) => r.id}
      select={(r) => ({ id: r.id, label: t("select", { name: r.name }) })}
      minWidth="min-w-[62.5rem]"
      menu={(r) => (
        <RowMenu
          testId={`actions-${r.id}`}
          label={t("actionsLabel", { name: r.name })}
          editHref={promoHref("coupons", filters, { dialog: { type: "edit", id: r.id } })}
          deleteHref={promoHref("coupons", filters, { dialog: { type: "delete", ids: [r.id] } })}
        />
      )}
    />
  );
}

/** Offers (design business-offers 00-01). */
export function OffersTable({
  list,
  filters,
}: {
  list: PromoPage<OfferRow>;
  filters: PromoFilters;
}) {
  const t = useTranslations("web.business.pricing.offers");
  const back = promoHref("offers", filters);
  const columns: Column<OfferRow>[] = [
    { key: "number", cell: (r) => <NumberCell number={r.number} /> },
    { key: "name", cell: (r) => r.name, strong: true, wrap: true },
    { key: "property", cell: (r) => r.propertyName ?? "-", wrap: true },
    { key: "unit", cell: (r) => r.unitName ?? "-", wrap: true },
    { key: "usage", cell: (r) => r.usage },
    { key: "value", cell: (r) => <ValueText value={r.value} type={r.type} /> },
    { key: "from", cell: (r) => <DayText day={r.from} /> },
    { key: "to", cell: (r) => <DayText day={r.to} /> },
    {
      key: "status",
      cell: (r) => (
        <PromoSwitch
          kind="offers"
          id={r.id}
          active={r.active}
          back={back}
          label={t("statusSwitch", { name: r.name })}
        />
      ),
    },
  ];
  return (
    <PromoTable
      kind="offers"
      rows={list.rows}
      filters={filters}
      columns={columns}
      rowKey={(r) => r.id}
      select={(r) => ({ id: r.id, label: t("select", { name: r.name }) })}
      minWidth="min-w-[62.5rem]"
      menu={(r) => (
        <RowMenu
          testId={`actions-${r.id}`}
          label={t("actionsLabel", { name: r.name })}
          editHref={promoHref("offers", filters, { dialog: { type: "edit", id: r.id } })}
          deleteHref={promoHref("offers", filters, { dialog: { type: "delete", ids: [r.id] } })}
        />
      )}
    />
  );
}

/**
 * Deals (design business-deals 00): one row per unit that can get a deal, with its running
 * deal. "Add deal price" opens the price dialog (a new deal, or the running one's price).
 */
export function DealsTable({
  list,
  filters,
  now,
}: {
  list: PromoPage<DealRow>;
  filters: PromoFilters;
  /** Server time, the timers' first value. */
  now: number;
}) {
  const t = useTranslations("web.business.pricing.deals");
  const back = promoHref("deals", filters);
  const priceHref = (r: DealRow) =>
    promoHref("deals", filters, { dialog: { type: "deal", unitId: r.unitId } });
  const columns: Column<DealRow>[] = [
    { key: "number", cell: (r) => <NumberCell number={r.deal?.number ?? null} /> },
    { key: "unit", cell: (r) => r.unitName || "-", strong: true, wrap: true },
    { key: "price", cell: (r) => <ValueText value={r.price} type="fixed" /> },
    { key: "dealPrice", cell: (r) => <ValueText value={r.deal?.price ?? null} type="fixed" /> },
    { key: "timer", cell: (r) => <DealTimer expireAt={r.deal?.expireAt ?? null} now={now} /> },
    {
      key: "setPrice",
      cell: (r) => (
        <Link
          href={priceHref(r)}
          scroll={false}
          data-set-price={r.unitId}
          className="inline-flex h-9 items-center justify-center rounded-lg bg-primary/60 px-4 text-xs font-bold whitespace-nowrap text-primary-foreground hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {r.deal ? t("editPrice") : t("addPrice")}
        </Link>
      ),
    },
    {
      key: "approval",
      cell: (r) => (
        <PromoSwitch
          kind="deals"
          id={r.deal?.id ?? null}
          active={r.deal?.active ?? false}
          back={back}
          label={t("approvalSwitch", { name: r.unitName })}
        />
      ),
    },
  ];
  return (
    <PromoTable
      kind="deals"
      rows={list.rows}
      filters={filters}
      columns={columns}
      rowKey={(r) => r.unitId}
      minWidth="min-w-[56.25rem]"
      menu={(r) => (
        <RowMenu
          testId={`actions-${r.unitId}`}
          label={t("actionsLabel", { name: r.unitName })}
          editHref={r.deal ? priceHref(r) : null}
          deleteHref={
            r.deal
              ? promoHref("deals", filters, { dialog: { type: "delete", ids: [r.deal.id] } })
              : null
          }
        />
      )}
    />
  );
}
