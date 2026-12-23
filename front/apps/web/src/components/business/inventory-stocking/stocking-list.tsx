import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import {
  KebabIcon,
  TrashIcon,
  ChevronDownIcon,
} from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { CloseIcon, PlusIcon } from "@/components/business/icons";
import { EyeIcon } from "@/components/business/products/product-icons";
import { tones } from "@/components/business/panel";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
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
  toolButton,
} from "@/components/business/purchases/list-parts";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/business/format";
import { deleteStockingAction } from "@/lib/business/stocking-actions";
import {
  NEW_STOCKING_PATH,
  STOCKING_COLUMNS,
  STOCKING_PATH,
  STOCKING_STATUSES,
  noStockingFilters,
  stockingPath,
  stockingsHref,
  toggledStockingColumns,
  type StockingColumn,
  type StockingFilters,
  type StockingNotice,
  type StockingPage,
  type StockingRow,
} from "@/lib/business/stocking";
import { StockingIcon } from "./stocking-icons";

/** The stock-count list (design A28 00): search, status filter, columns, add, the table and pages. */

const NS = "web.business.stocking";

function StatusBadge({ isDraft }: { isDraft: boolean }) {
  const t = useTranslations(NS);
  return (
    <span
      data-status={isDraft ? "draft" : "approved"}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-bold",
        isDraft ? tones.attention : tones.success,
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {t(`status.${isDraft ? "draft" : "approved"}`)}
    </span>
  );
}

/** "جميع الحالات": all / approved / draft, as a small dropdown of links. */
function StatusFilter({ filters }: { filters: StockingFilters }) {
  const t = useTranslations(NS);
  const label = filters.status ? t(`status.${filters.status}`) : t("status.all");
  const option = (status: StockingFilters["status"], text: string) => {
    const active = filters.status === status;
    return (
      <li key={status ?? "all"}>
        <Link
          href={stockingsHref({ ...filters, status, page: 1 })}
          data-status-option={status ?? "all"}
          aria-current={active ? "true" : undefined}
          className={cn(menuItem, active && "bg-accent font-bold")}
        >
          {text}
        </Link>
      </li>
    );
  };
  return (
    <Dropdown
      testId="status-filter"
      summaryClassName={toolButton}
      panelClassName="end-0"
      summary={
        <>
          {label}
          <ChevronDownIcon className="size-4 text-muted-foreground" />
        </>
      }
    >
      <ul className="flex min-w-40 flex-col">
        {option(null, t("status.all"))}
        {STOCKING_STATUSES.map((status) => option(status, t(`status.${status}`)))}
      </ul>
    </Dropdown>
  );
}

export function StockingToolbar({ filters }: { filters: StockingFilters }) {
  const t = useTranslations(NS);
  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
    >
      <SearchBox
        id="stocking-search"
        action={STOCKING_PATH}
        value={filters.search}
        hide={filters.hide}
      />
      <div className="flex flex-wrap items-center gap-3">
        <StatusFilter filters={filters} />
        <ColumnsMenu
          columns={STOCKING_COLUMNS}
          hidden={filters.hide}
          label={(column) => t(`columns.${column}`)}
          hrefOf={(column) =>
            stockingsHref({ ...filters, hide: toggledStockingColumns(filters.hide, column) })
          }
        />
        <Link href={NEW_STOCKING_PATH} data-add="stocking" className={cn(primaryLink, "h-11 px-5")}>
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      </div>
    </section>
  );
}

function cellText(row: StockingRow, column: StockingColumn): string {
  switch (column) {
    case "number":
      return row.number ?? "-";
    case "warehouse":
      return row.warehouseName;
    case "date":
      return formatDay(row.date);
    case "description":
      return row.description || "-";
    case "status":
      return "";
  }
}

export function StockingCard({ list, filters }: { list: StockingPage; filters: StockingFilters }) {
  const t = useTranslations(NS);
  const shown = STOCKING_COLUMNS.filter((c) => !filters.hide.includes(c));
  const filtered = Boolean(filters.search || filters.status);
  return (
    <section
      aria-labelledby="stocking-card-title"
      data-list="stocking"
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id="stocking-card-title" className="text-base font-bold text-foreground">
          {t("cardTitle")}
        </h2>
        <span className="text-xs text-muted-foreground" data-count>
          {t("count", { count: list.total })}
        </span>
      </header>
      {list.rows.length === 0 ? (
        <EmptyState
          icon={<StockingIcon className="size-6" />}
          title={filtered ? t("empty.filteredTitle") : t("empty.title")}
          body={filtered ? t("empty.filteredBody") : t("empty.body")}
          action={
            filtered ? (
              <Link
                href={stockingsHref({ ...noStockingFilters, hide: filters.hide })}
                className={cn(outlineLink, "mt-2")}
              >
                {t("empty.clear")}
              </Link>
            ) : (
              <Link href={NEW_STOCKING_PATH} className={cn(primaryLink, "mt-2")}>
                <PlusIcon className="size-4" />
                {t("add")}
              </Link>
            )
          }
        />
      ) : (
        <div className="overflow-x-auto xl:overflow-visible">
          <table className="w-full min-w-[48rem] border-collapse">
            <thead className="bg-muted/40">
              <tr>
                {shown.map((column) => (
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
                <tr key={row.id} data-row={row.id} className="border-t border-border">
                  {shown.map((column) =>
                    column === "number" ? (
                      <td key={column} className={bodyCell}>
                        <Link
                          href={stockingPath(row.id)}
                          dir="ltr"
                          data-open-stocking={row.number ?? row.id}
                          className="font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {row.number ?? "-"}
                        </Link>
                      </td>
                    ) : column === "status" ? (
                      <td key={column} data-cell="status" className={bodyCell}>
                        <StatusBadge isDraft={row.isDraft} />
                      </td>
                    ) : (
                      <td
                        key={column}
                        data-cell={column}
                        className={cn(
                          bodyCell,
                          column === "date" ? "text-muted-foreground" : undefined,
                        )}
                      >
                        <span dir={column === "date" ? "ltr" : undefined}>
                          {cellText(row, column)}
                        </span>
                      </td>
                    ),
                  )}
                  <td className={bodyCell}>
                    <RowMenu row={row} filters={filters} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager
        page={list.page}
        lastPage={list.lastPage}
        shown={t("shown", { count: list.rows.length, total: list.total })}
        hrefOf={(page) => stockingsHref({ ...filters, page })}
      />
    </section>
  );
}

export function StockingError({ filters }: { filters: StockingFilters }) {
  const t = useTranslations(NS);
  return <ErrorCard title={t("error.list")} retryHref={stockingsHref(filters)} />;
}

export function StockingNoticeBar({
  notice,
  filters,
}: {
  notice: StockingNotice;
  filters: StockingFilters;
}) {
  const t = useTranslations(NS);
  return (
    <NoticeBar
      notice={notice}
      failed={notice.endsWith("_failed")}
      text={t(`notice.${notice}`)}
      closeHref={stockingsHref(filters)}
    />
  );
}

/** ⋮ of a count: view and delete. */
function RowMenu({ row, filters }: { row: StockingRow; filters: StockingFilters }) {
  const t = useTranslations(NS);
  return (
    <Dropdown
      testId={`actions-${row.id}`}
      summaryLabel={t("actions.of", { number: row.number ?? row.id })}
      summaryClassName="size-9 justify-center rounded-md text-muted-foreground hover:bg-accent"
      panelClassName="end-0 mt-1"
      summary={<KebabIcon className="size-5" />}
    >
      <ul className="flex flex-col">
        <li>
          <Link href={stockingPath(row.id)} className={menuItem} data-action="view">
            <EyeIcon className="size-4 text-muted-foreground" />
            {t("actions.view")}
          </Link>
        </li>
        <li>
          <Link
            href={stockingsHref(filters, { delete: row.id })}
            scroll={false}
            className={cn(menuItem, "text-destructive")}
            data-action="delete"
          >
            <TrashIcon className="size-4" />
            {t("actions.delete")}
          </Link>
        </li>
      </ul>
    </Dropdown>
  );
}

const DELETE_CANCEL_ID = "stocking-delete-cancel";

/** "Delete this count?" overlay (`?delete=<id>`). */
export function StockingDeleteDialog({ id, filters }: { id: string; filters: StockingFilters }) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const closeHref = stockingsHref(filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId={DELETE_CANCEL_ID} dialog="delete">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="stocking-delete-title"
        aria-describedby="stocking-delete-body"
        className="relative flex w-full max-w-sm flex-col items-center gap-3 rounded-xl bg-card p-6 text-center text-card-foreground shadow-xl"
      >
        <Link
          href={closeHref}
          scroll={false}
          aria-label={t("delete.close")}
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
        <h2 id="stocking-delete-title" className="text-lg font-bold text-foreground">
          {t("delete.title")}
        </h2>
        <p id="stocking-delete-body" className="text-sm text-muted-foreground">
          {t("delete.body")}
        </p>
        <form action={deleteStockingAction} className="mt-2 flex w-full flex-col gap-2 sm:flex-row">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="back" value={closeHref} />
          <button
            type="submit"
            data-confirm-delete="true"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-destructive px-4 text-sm font-bold text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("delete.confirm")}
          </button>
          <Link
            id={DELETE_CANCEL_ID}
            href={closeHref}
            scroll={false}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("delete.cancel")}
          </Link>
        </form>
      </div>
    </PromoOverlay>
  );
}
