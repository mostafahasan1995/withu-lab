import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { KebabIcon, TrashIcon } from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { PencilIcon, PlusIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import {
  ColumnsMenu,
  EmptyState,
  ErrorCard,
  NoticeBar,
  Pager,
  SearchBox,
  bodyCell,
  headCell,
  menuItem,
  toolLink,
} from "@/components/business/purchases/list-parts";
import { BoxIcon } from "@/components/business/warehouses/warehouse-icons";
import { Link } from "@/i18n/navigation";
import { PRODUCT_SETTINGS_PATH } from "@/lib/business/product-settings";
import {
  PRODUCTS_EXPORT_PATH,
  PRODUCTS_PATH,
  PRODUCT_COLUMNS,
  isLowStock,
  noProductFilters,
  productCellText,
  productsHref,
  toggledProductColumns,
  type ProductColumn,
  type ProductFilters,
  type ProductNotice,
  type ProductPage,
  type ProductRow,
} from "@/lib/business/products";
import { DownloadIcon, EyeIcon } from "./product-icons";
import { ProductsImport } from "./product-import";

/**
 * The products list ("المنتجات", QA B18, aligned to the A19 design): search, Excel import/export,
 * columns, add; a table whose rows carry the product icon, type, prices, a current-quantity cell
 * with a low-stock badge and a status badge, and a ⋮ menu (view, edit, delete). The dialogs are
 * opened by the URL (server components: every choice is a link or a form).
 */

const NS = "web.business.productList";

/** Latin values kept in `dir="ltr"` inside the RTL table. */
const LTR = new Set<ProductColumn>(["number", "purchasePrice", "sellingPrice", "quantity"]);
/** Columns drawn with their own icon or badge (not plain `productCellText`). */
const WRAP = new Set<ProductColumn>(["name", "warehouse"]);

export function ProductsToolbar({ filters }: { filters: ProductFilters }) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const back = productsHref(filters);
  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      {/* Keyed by the search: its input is uncontrolled, so "مسح البحث" must empty it too. */}
      <SearchBox
        key={filters.search ?? ""}
        id="products-search"
        action={PRODUCTS_PATH}
        value={filters.search}
        hide={filters.hide}
      />
      <div className="flex flex-wrap items-center gap-3">
        <ColumnsMenu
          columns={PRODUCT_COLUMNS}
          hidden={filters.hide}
          label={(column) => t(`columns.${column}`)}
          hrefOf={(column) =>
            productsHref({ ...filters, hide: toggledProductColumns(filters.hide, column) })
          }
        />
        <a
          href={`/${locale}${PRODUCTS_EXPORT_PATH}`}
          data-export="products"
          className={cn(outlineLink, "h-11 px-5")}
        >
          <DownloadIcon className="size-4" />
          {t("excel.export")}
        </a>
        <ProductsImport back={back} />
        <Link href={PRODUCT_SETTINGS_PATH} className={toolLink} data-settings-link="true">
          {t("settings")}
        </Link>
        <Link
          href={productsHref(filters, { dialog: { type: "add" } })}
          scroll={false}
          data-add="product"
          className={cn(primaryLink, "h-11 px-5")}
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      </div>
    </section>
  );
}

export function ProductsCard({ list, filters }: { list: ProductPage; filters: ProductFilters }) {
  const t = useTranslations(NS);
  const filtered = Boolean(filters.search);
  return (
    <section
      aria-labelledby="products-card-title"
      data-list="products"
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id="products-card-title" className="text-base font-bold text-foreground">
          {t("title")}
        </h2>
        <span className="text-xs text-muted-foreground" data-warehouses-count>
          {t("warehousesCount", { count: list.warehousesCount })}
        </span>
      </header>
      {list.rows.length === 0 ? (
        <EmptyState
          icon={<BoxIcon className="size-6" />}
          title={filtered ? t("empty.filteredTitle") : t("empty.title")}
          body={filtered ? t("empty.filteredBody") : t("empty.body")}
          action={
            filtered ? (
              <Link
                href={productsHref({ ...noProductFilters, hide: filters.hide })}
                className={cn(outlineLink, "mt-2")}
              >
                {t("empty.clear")}
              </Link>
            ) : (
              <Link
                href={productsHref(filters, { dialog: { type: "add" } })}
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
        // Scrolls sideways below xl; from xl up it fits and the menus may overflow.
        <div className="overflow-x-auto xl:overflow-visible">
          <ProductsTable rows={list.rows} filters={filters} />
        </div>
      )}
      <Pager
        page={list.page}
        lastPage={list.lastPage}
        shown={t("shown", { count: list.rows.length, total: list.total })}
        hrefOf={(page) => productsHref({ ...filters, page })}
      />
    </section>
  );
}

function ProductsTable({ rows, filters }: { rows: ProductRow[]; filters: ProductFilters }) {
  const t = useTranslations(NS);
  const tb = useTranslations("web.business");
  const columns = PRODUCT_COLUMNS.filter((column) => !filters.hide.includes(column));
  return (
    <table className="w-full min-w-[56rem] border-collapse" data-table="products">
      <thead className="bg-muted/50">
        <tr>
          {columns.map((column) => (
            <th key={column} scope="col" className={cn(headCell, "px-3")} data-col={column}>
              {t(`columns.${column}`)}
            </th>
          ))}
          <th scope="col" className={cn(headCell, "w-14 px-3")}>
            {t("columns.actions")}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} data-row={row.id} className="border-t border-border">
            {columns.map((column) => (
              <td
                key={column}
                data-cell={column}
                className={cn(
                  bodyCell,
                  "px-3",
                  column === "number" ? "font-bold text-primary" : "font-bold",
                  WRAP.has(column) && "min-w-[6rem] whitespace-normal break-words",
                  column === "name" && "min-w-[11rem]",
                )}
              >
                <ProductCell row={row} column={column} currency={tb("currencyShort")} />
              </td>
            ))}
            <td className={cn(bodyCell, "px-3")}>
              <RowMenu row={row} filters={filters} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One cell: the product icon + name, the type, the quantity with a low-stock badge, the status
 * badge, or a plain `productCellText` value. */
function ProductCell({
  row,
  column,
  currency,
}: {
  row: ProductRow;
  column: ProductColumn;
  currency: string;
}) {
  const t = useTranslations(NS);
  if (column === "name") {
    return (
      <span className="flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <BoxIcon className="size-5" />
        </span>
        <span>{row.name || "-"}</span>
      </span>
    );
  }
  if (column === "type") {
    return <span>{t(`types.${row.productType === "combined" ? "combined" : "product"}`)}</span>;
  }
  if (column === "quantity") {
    return (
      <span className="flex items-center gap-2" dir="ltr">
        <span>{productCellText(row, column, currency)}</span>
        {isLowStock(row) ? (
          <span
            data-low-stock
            className="rounded-md bg-warning/10 px-2 py-0.5 text-[0.7rem] font-bold text-warning"
          >
            {t("lowStock")}
          </span>
        ) : null}
      </span>
    );
  }
  if (column === "status") {
    return <StatusBadge forSale={row.forSale} />;
  }
  return (
    <span dir={LTR.has(column) ? "ltr" : undefined}>{productCellText(row, column, currency)}</span>
  );
}

function StatusBadge({ forSale }: { forSale: boolean }) {
  const t = useTranslations(NS);
  return (
    <span
      data-status={forSale ? "for-sale" : "not-for-sale"}
      className={cn(
        "inline-flex items-center rounded-md px-2.5 py-1 text-xs font-bold",
        forSale ? tones.success : "bg-muted text-muted-foreground",
      )}
    >
      {t(forSale ? "status.forSale" : "status.notForSale")}
    </span>
  );
}

function RowMenu({ row, filters }: { row: ProductRow; filters: ProductFilters }) {
  const t = useTranslations(NS);
  return (
    <Dropdown
      testId={`actions-${row.id}`}
      summaryLabel={t("actionsOf", { name: row.name })}
      summaryClassName="size-9 justify-center rounded-md text-muted-foreground hover:bg-accent"
      panelClassName="end-0 mt-1"
      summary={<KebabIcon className="size-5" />}
    >
      <ul className="flex flex-col">
        <li>
          <Link
            href={productsHref(filters, { dialog: { type: "view", id: row.id } })}
            scroll={false}
            className={menuItem}
            data-action="view"
          >
            <EyeIcon className="size-4 text-muted-foreground" />
            {t("view")}
          </Link>
        </li>
        <li>
          <Link
            href={productsHref(filters, { dialog: { type: "edit", id: row.id } })}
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
            href={productsHref(filters, { dialog: { type: "delete", id: row.id } })}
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

export function ProductsError({ filters }: { filters: ProductFilters }) {
  const t = useTranslations(NS);
  return <ErrorCard title={t("error")} retryHref={productsHref(filters)} />;
}

export function ProductsNoticeBar({
  notice,
  filters,
}: {
  notice: ProductNotice;
  filters: ProductFilters;
}) {
  const t = useTranslations(`${NS}.notice`);
  return (
    <NoticeBar notice={notice} text={t(notice)} failed={false} closeHref={productsHref(filters)} />
  );
}
