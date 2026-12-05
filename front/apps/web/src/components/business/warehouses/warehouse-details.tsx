import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { TrashIcon } from "@/components/business/contracts/contract-icons";
import { MailIcon, PhoneIcon } from "@/components/business/customers/customer-icons";
import {
  bodyCell,
  headCell,
  ListCard,
  ListEmpty,
  ListError,
  NumberCell,
  Pager,
} from "@/components/business/customers/list-parts";
import { GlobeIcon, PencilIcon, type IconComponent } from "@/components/business/icons";
import { Link } from "@/i18n/navigation";
import { formatDay, money } from "@/lib/business/format";
import {
  noWarehouseFilters,
  productsPage,
  warehouseHref,
  warehousesListHref,
  type ListPage,
  type WarehouseDetail,
  type WarehouseInvoice,
  type WarehouseProduct,
  type WarehouseTab,
} from "@/lib/business/warehouses";
import { BoxIcon, ReceiptIcon } from "./warehouse-icons";

/**
 * One warehouse (no design: the row menu's "تفاصيل"): its details, edit / delete (the list's
 * dialogs), and two lists: its products ("المنتجات") and the sales e-invoices that sold them
 * ("الفواتير"), each opened by the row buttons of the list.
 */

function Info({
  icon: Icon,
  label,
  value,
  field,
  ltr,
}: {
  icon: IconComponent;
  label: string;
  value: string | null;
  field: string;
  ltr?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-start gap-2 py-3" data-info={field}>
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span
          className="truncate text-sm font-bold text-foreground"
          dir={ltr ? "ltr" : undefined}
        >
          {value ?? "-"}
        </span>
      </div>
    </div>
  );
}

const actionLink =
  "inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function WarehouseInfo({ warehouse }: { warehouse: WarehouseDetail }) {
  const t = useTranslations("web.business.warehouses");
  const { record } = warehouse;
  const address = [record.country, record.city, record.street].filter(Boolean).join(" - ") || null;
  return (
    <section
      aria-labelledby="warehouse-info-title"
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
      data-warehouse={record.id}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <div className="flex items-center gap-3">
          <h2 id="warehouse-info-title" className="text-base font-bold text-foreground">
            {record.name}
          </h2>
          <NumberCell number={record.number} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={warehousesListHref(noWarehouseFilters, {
              dialog: { type: "edit", id: record.id },
            })}
            className={cn(actionLink, "text-foreground")}
            data-action="edit"
          >
            <PencilIcon className="size-4 text-info" />
            {t("actions.edit")}
          </Link>
          <Link
            href={warehousesListHref(noWarehouseFilters, {
              dialog: { type: "delete", id: record.id },
            })}
            className={cn(actionLink, "text-destructive")}
            data-action="delete"
          >
            <TrashIcon className="size-4" />
            {t("actions.delete")}
          </Link>
        </div>
      </header>
      <div className="grid gap-x-6 px-5 sm:grid-cols-2 lg:grid-cols-4 lg:px-6">
        <Info icon={PhoneIcon} label={t("columns.phone")} value={record.phone} field="phone" ltr />
        <Info icon={MailIcon} label={t("columns.email")} value={record.email} field="email" ltr />
        <Info icon={GlobeIcon} label={t("details.address")} value={address} field="address" />
        <Info
          icon={BoxIcon}
          label={t("columns.productsCount")}
          value={String(record.productsCount)}
          field="productsCount"
        />
      </div>
    </section>
  );
}

/** "المنتجات" / "الفواتير" tabs of the details page. */
export function WarehouseTabs({ id, tab }: { id: string; tab: WarehouseTab }) {
  const t = useTranslations("web.business.warehouses.details");
  const tabs: { key: WarehouseTab; icon: IconComponent }[] = [
    { key: "products", icon: BoxIcon },
    { key: "invoices", icon: ReceiptIcon },
  ];
  return (
    <nav aria-label={t("tabsLabel")} className="border-b border-border">
      <ul className="flex gap-6">
        {tabs.map(({ key, icon: Icon }) => {
          const active = key === tab;
          return (
            <li key={key}>
              <Link
                href={warehouseHref(id, key)}
                aria-current={active ? "page" : undefined}
                data-tab={key}
                className={cn(
                  "inline-flex h-12 items-center gap-2 border-b-2 text-sm whitespace-nowrap transition-colors",
                  active
                    ? "border-primary font-bold text-primary"
                    : "border-transparent font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" />
                {t(`tabs.${key}`)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const amount = (value: number | null) =>
  value === null ? "-" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);

export function WarehouseProducts({
  warehouse,
  page,
}: {
  warehouse: WarehouseDetail;
  page: number;
}) {
  const t = useTranslations("web.business.warehouses.products");
  const id = warehouse.record.id;
  const list = productsPage(warehouse.products, page);
  const cells: [string, (row: WarehouseProduct) => ReactNode][] = [
    ["code", (row) => <span dir="ltr">{row.code ?? "-"}</span>],
    ["name", (row) => <span className="font-bold text-foreground">{row.name}</span>],
    ["category", (row) => row.category ?? "-"],
    ["brand", (row) => row.brand ?? "-"],
    ["unit", (row) => row.unit ?? "-"],
    ["count", (row) => <span className="text-foreground">{row.count}</span>],
    ["purchasePrice", (row) => <span dir="ltr">{amount(row.purchasePrice)}</span>],
    [
      "sellingPrice",
      (row) => <span dir="ltr">{row.forSale ? amount(row.sellingPrice) : "-"}</span>,
    ],
  ];
  return (
    <ListCard
      id="warehouse-products"
      title={t("title")}
      count={t("count", { count: list.total })}
      footer={
        list.total > 0 ? (
          <Pager
            page={list.page}
            lastPage={list.lastPage}
            shown={t("shown", { count: list.rows.length, total: list.total })}
            hrefOf={(n) => warehouseHref(id, "products", n)}
          />
        ) : null
      }
    >
      {list.rows.length === 0 ? (
        <ListEmpty
          icon={<BoxIcon className="size-6" />}
          title={t("empty.title")}
          body={t("empty.body")}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] border-collapse" data-table="warehouse-products">
            <thead className="bg-muted/50">
              <tr>
                <th scope="col" className={headCell}>
                  {t("columns.number")}
                </th>
                {cells.map(([key]) => (
                  <th key={key} scope="col" className={headCell}>
                    {t(`columns.${key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.rows.map((row) => (
                <tr key={row.id} className="border-t border-border" data-product-row={row.id}>
                  <td className={bodyCell}>
                    <NumberCell number={row.number} />
                  </td>
                  {cells.map(([key, cell]) => (
                    <td key={key} className={bodyCell}>
                      {cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ListCard>
  );
}

export function WarehouseInvoices({
  id,
  result,
}: {
  id: string;
  result: ({ state: "ok" } & ListPage<WarehouseInvoice>) | { state: "error" };
}) {
  const t = useTranslations("web.business.warehouses.invoices");
  const tb = useTranslations("web.business");
  if (result.state === "error") {
    return <ListError title={t("error")} retryHref={warehouseHref(id, "invoices")} />;
  }
  const cells: [string, (row: WarehouseInvoice) => ReactNode][] = [
    ["date", (row) => <span dir="ltr">{formatDay(row.date)}</span>],
    ["type", (row) => (row.type ? t(`types.${row.type}`) : "-")],
    ["client", (row) => row.client ?? "-"],
    [
      "items",
      (row) => (
        <span className="text-foreground">
          {row.items.map((item) => `${item.name} × ${item.quantity}`).join("، ") || "-"}
        </span>
      ),
    ],
    ["status", (row) => (row.status ? t(`statuses.${row.status}`) : "-")],
    [
      "total",
      (row) => (
        <span dir="ltr" className="font-bold text-foreground">
          {money(row.total, tb("currencyShort"))}
        </span>
      ),
    ],
  ];
  return (
    <ListCard
      id="warehouse-invoices"
      title={t("title")}
      count={t("count", { count: result.total })}
      footer={
        result.total > 0 ? (
          <Pager
            page={result.page}
            lastPage={result.lastPage}
            shown={t("shown", { count: result.rows.length, total: result.total })}
            hrefOf={(n) => warehouseHref(id, "invoices", n)}
          />
        ) : null
      }
    >
      {result.rows.length === 0 ? (
        <ListEmpty
          icon={<ReceiptIcon className="size-6" />}
          title={t("empty.title")}
          body={t("empty.body")}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] border-collapse" data-table="warehouse-invoices">
            <thead className="bg-muted/50">
              <tr>
                <th scope="col" className={headCell}>
                  {t("columns.number")}
                </th>
                {cells.map(([key]) => (
                  <th key={key} scope="col" className={headCell}>
                    {t(`columns.${key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row) => (
                <tr key={row.id} className="border-t border-border" data-invoice-row={row.id}>
                  <td className={bodyCell}>
                    <NumberCell number={row.number} />
                  </td>
                  {cells.map(([key, cell]) => (
                    <td key={key} className={cn(bodyCell, key === "items" && "whitespace-normal")}>
                      {cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ListCard>
  );
}

