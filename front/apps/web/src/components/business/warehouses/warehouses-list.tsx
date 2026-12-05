import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { KebabIcon, TrashIcon } from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import {
  bodyCell,
  ColumnsMenu,
  headCell,
  ListCard,
  ListEmpty,
  ListError,
  ListSearch,
  menuItem,
  NoticeBanner,
  NumberCell,
  Pager,
} from "@/components/business/customers/list-parts";
import { CloseIcon, PencilIcon, PlusIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import {
  noWarehouseFilters,
  toggledWarehouseColumns,
  WAREHOUSE_COLUMNS,
  WAREHOUSE_SEARCH_MAX,
  warehouseHref,
  warehousesHref,
  warehousesListHref,
  type ListPage,
  type WarehouseColumn,
  type WarehouseFilters,
  type WarehouseNotice,
  type WarehouseRecord,
} from "@/lib/business/warehouses";
import { deleteWarehouseAction } from "@/lib/business/warehouses-actions";
import { DetailsIcon, WarehouseIcon } from "./warehouse-icons";

/**
 * The warehouses list (design business-warehouses 00): search, columns, add, the table with the
 * "Products" / "Invoices" buttons and a row menu (details, edit, delete), and the pages; the
 * dialogs (01-03) are opened by the URL. Server components: every choice is a link or a form.
 */

/** A small outlined button of a row ("المنتجات" / "الفواتير"). */
export const rowButton =
  "inline-flex h-9 items-center justify-center rounded-lg border border-border bg-card px-4 text-xs font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function WarehousesToolbar({ filters }: { filters: WarehouseFilters }) {
  const t = useTranslations("web.business.warehouses");
  const locale = useLocale();
  const shown = (column: WarehouseColumn) => !filters.hide.includes(column);
  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <ListSearch
        action={`/${locale}${warehousesHref}`}
        id="warehouses-search"
        name="q"
        value={filters.q}
        label={t("search")}
        maxLength={WAREHOUSE_SEARCH_MAX}
        keep={filters.hide.length ? { hide: filters.hide.join(",") } : {}}
      />
      <div className="flex flex-wrap items-center gap-3">
        <ColumnsMenu
          columns={WAREHOUSE_COLUMNS.map((column) => ({
            key: column,
            label: t(`columns.${column}`),
            shown: shown(column),
            href: warehousesListHref({
              ...filters,
              hide: toggledWarehouseColumns(filters.hide, column),
            }),
          }))}
        />
        <Link
          href={warehousesListHref(filters, { dialog: { type: "add" } })}
          scroll={false}
          data-add="warehouse"
          className={cn(primaryLink, "h-11 px-5")}
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      </div>
    </section>
  );
}

/** Kebab menu of a row: details, edit, delete (design 00). */
function RowMenu({ row, filters }: { row: WarehouseRecord; filters: WarehouseFilters }) {
  const t = useTranslations("web.business.warehouses.actions");
  return (
    <Dropdown
      testId={`warehouse-${row.id}`}
      summaryLabel={t("menu", { name: row.name })}
      summaryClassName="size-9 justify-center rounded-md text-muted-foreground hover:bg-accent"
      panelClassName="end-0 mt-1"
      summary={<KebabIcon className="size-5" />}
    >
      <ul className="flex flex-col">
        <li>
          <Link href={warehouseHref(row.id)} className={menuItem} data-action="details">
            <DetailsIcon className="size-4 text-foreground" />
            {t("details")}
          </Link>
        </li>
        <li>
          <Link
            href={warehousesListHref(filters, { dialog: { type: "edit", id: row.id } })}
            scroll={false}
            className={menuItem}
            data-action="edit"
          >
            <PencilIcon className="size-4 text-info" />
            {t("edit")}
          </Link>
        </li>
        <li>
          <Link
            href={warehousesListHref(filters, { dialog: { type: "delete", id: row.id } })}
            scroll={false}
            className={cn(menuItem, "text-destructive")}
            data-action="delete"
          >
            <TrashIcon className="size-4" />
            {t("delete")}
          </Link>
        </li>
      </ul>
    </Dropdown>
  );
}

export function WarehousesTable({
  list,
  filters,
}: {
  list: ListPage<WarehouseRecord>;
  filters: WarehouseFilters;
}) {
  const t = useTranslations("web.business.warehouses");
  const shown = (column: WarehouseColumn) => !filters.hide.includes(column);
  const cells: Record<WarehouseColumn, (row: WarehouseRecord) => ReactNode> = {
    name: (row) => <span className="font-bold text-foreground">{row.name}</span>,
    phone: (row) => <span dir="ltr">{row.phone ?? "-"}</span>,
    country: (row) => row.country ?? "-",
    city: (row) => row.city ?? "-",
    email: (row) => <span dir="ltr">{row.email ?? "-"}</span>,
    productsCount: (row) => <span className="text-foreground">{row.productsCount}</span>,
    products: (row) => (
      <Link
        href={warehouseHref(row.id, "products")}
        className={rowButton}
        data-row-link="products"
      >
        {t("columns.products")}
      </Link>
    ),
    invoices: (row) => (
      <Link
        href={warehouseHref(row.id, "invoices")}
        className={rowButton}
        data-row-link="invoices"
      >
        {t("columns.invoices")}
      </Link>
    ),
  };
  const columns = WAREHOUSE_COLUMNS.filter(shown);
  return (
    <table className="w-full min-w-[64rem] border-collapse" data-table="warehouses">
      <thead className="bg-muted/50">
        <tr>
          <th scope="col" className={headCell}>
            {t("columns.number")}
          </th>
          {columns.map((column) => (
            <th key={column} scope="col" className={headCell} data-col={column}>
              {t(`columns.${column}`)}
            </th>
          ))}
          <th scope="col" className={cn(headCell, "w-16")}>
            {t("columns.actions")}
          </th>
        </tr>
      </thead>
      <tbody>
        {list.rows.map((row) => (
          <tr key={row.id} className="border-t border-border" data-warehouse-row={row.id}>
            <td className={bodyCell}>
              <Link href={warehouseHref(row.id)} className="hover:underline">
                <NumberCell number={row.number} />
              </Link>
            </td>
            {columns.map((column) => (
              <td key={column} className={cn(bodyCell, "py-3")} data-col={column}>
                {cells[column](row)}
              </td>
            ))}
            <td className={bodyCell}>
              <RowMenu row={row} filters={filters} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The card: count, the table (or an empty note) and the pages. */
export function WarehousesCard({
  list,
  filters,
}: {
  list: ListPage<WarehouseRecord>;
  filters: WarehouseFilters;
}) {
  const t = useTranslations("web.business.warehouses");
  const tc = useTranslations("web.business.pricing.common.filters");
  return (
    <ListCard
      id="warehouses"
      title={t("title")}
      count={t("count", { count: list.total })}
      footer={
        <Pager
          page={list.page}
          lastPage={list.lastPage}
          shown={t("shown", { count: list.rows.length, total: list.total })}
          hrefOf={(page) => warehousesListHref({ ...filters, page })}
        />
      }
    >
      {list.rows.length === 0 ? (
        <ListEmpty
          icon={<WarehouseIcon className="size-6" />}
          title={filters.q ? t("empty.filteredTitle") : t("empty.title")}
          body={filters.q ? t("empty.filteredBody") : t("empty.body")}
          action={
            filters.q ? (
              <Link
                href={warehousesListHref({ ...noWarehouseFilters, hide: filters.hide })}
                className={cn(outlineLink, "mt-2")}
              >
                {tc("clear")}
              </Link>
            ) : (
              <Link
                href={warehousesListHref(filters, { dialog: { type: "add" } })}
                scroll={false}
                className={cn(primaryLink, "mt-2")}
              >
                <PlusIcon className="size-4" />
                {t("add")}
              </Link>
            )
          }
        />
      ) : (
        // Scrolls sideways on phones and tablets; from xl up it fits and the menus may overflow.
        <div className="overflow-x-auto xl:overflow-visible">
          <WarehousesTable list={list} filters={filters} />
        </div>
      )}
    </ListCard>
  );
}

export function WarehousesError({ filters }: { filters: WarehouseFilters }) {
  const t = useTranslations("web.business.warehouses");
  return <ListError title={t("error")} retryHref={warehousesListHref(filters)} />;
}

export function WarehousesNotice({ notice }: { notice: WarehouseNotice }) {
  const t = useTranslations("web.business.warehouses.notice");
  return (
    <NoticeBanner
      notice={notice}
      failed={notice === "delete_failed" || notice === "not_found"}
      text={t(notice)}
    />
  );
}

const DELETE_CANCEL_ID = "warehouse-delete-cancel";

/** "Delete this warehouse?" (design 03); the confirm button posts to the delete action. */
export function WarehouseDeleteDialog({ id, filters }: { id: string; filters: WarehouseFilters }) {
  const t = useTranslations("web.business.warehouses.delete");
  const tc = useTranslations("web.business.pricing.common.dialog");
  const locale = useLocale();
  const closeHref = warehousesListHref(filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId={DELETE_CANCEL_ID} dialog="delete">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="warehouse-delete-title"
        aria-describedby="warehouse-delete-body"
        className="relative flex w-full max-w-sm flex-col items-center gap-3 rounded-xl bg-card p-6 text-center text-card-foreground shadow-xl"
      >
        <Link
          href={closeHref}
          scroll={false}
          aria-label={tc("close")}
          className="absolute end-4 top-4 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CloseIcon className="size-4" />
        </Link>
        <span
          className={cn(
            "flex size-12 items-center justify-center rounded-lg border border-destructive/20",
            tones.danger,
          )}
        >
          <TrashIcon className="size-6" />
        </span>
        <h2 id="warehouse-delete-title" className="text-lg font-bold text-foreground">
          {t("title")}
        </h2>
        <p id="warehouse-delete-body" className="text-sm text-muted-foreground">
          {t("body")}
        </p>
        <form
          action={deleteWarehouseAction}
          className="mt-2 flex w-full flex-col gap-2 sm:flex-row"
        >
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="back" value={closeHref} />
          <button
            type="submit"
            data-confirm-delete="true"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-destructive px-4 text-sm font-bold text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {tc("confirm")}
          </button>
          <Link
            id={DELETE_CANCEL_ID}
            href={closeHref}
            scroll={false}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {tc("cancel")}
          </Link>
        </form>
      </div>
    </PromoOverlay>
  );
}
