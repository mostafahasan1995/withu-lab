import { cn } from "@withu/ui";
import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { KebabIcon, TrashIcon } from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { ExportMenu } from "@/components/business/hr-records/export-menu";
import { CloseIcon, PencilIcon, PlusIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { bulkFormId } from "@/components/business/pricing/bulk";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { SelectAll } from "@/components/business/pricing/select-all";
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
} from "@/components/business/purchases/list-parts";
import { CostCenterIcon } from "@/components/business/shell/nav-icons";
import { Link } from "@/i18n/navigation";
import { deleteCostCentersAction } from "@/lib/business/cost-centers-actions";
import {
  COST_CENTER_COLUMNS,
  COST_CENTERS_PATH,
  costCentersHref,
  noCostCenterFilters,
  toggledCostCenterColumns,
  type CostCenterColumn,
  type CostCenterFilters,
  type CostCenterNotice,
  type CostCenterRow,
  type CostCentersPage,
} from "@/lib/business/cost-centers";

/**
 * The cost centers list (design A26 01): search, columns, add, the ⋮ menu (print / Excel / copy),
 * the table with a checkbox and a menu per row (edit, delete), the delete of the ticked rows,
 * pages and the delete dialog. Server components: every choice is a link or a form.
 */

const NS = "web.business.costCenters";
const BULK = "cost-centers";

function cellText(row: CostCenterRow, column: CostCenterColumn): string {
  switch (column) {
    case "number":
      return row.number ? `#${row.number}` : "-";
    case "name":
      return row.name || "-";
    case "code":
      return row.code || "-";
  }
}

export function CostCentersToolbar({
  filters,
  rows,
}: {
  filters: CostCenterFilters;
  rows: CostCenterRow[];
}) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const shown = COST_CENTER_COLUMNS.filter((c) => !filters.hide.includes(c));
  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
    >
      <SearchBox
        id="cost-centers-search"
        action={COST_CENTERS_PATH}
        value={filters.search}
        hide={filters.hide}
      />
      <div className="flex flex-wrap items-center gap-3">
        {/* Opens the delete dialog for the ticked rows (`?delete=a&delete=b`). */}
        <Form action={`/${locale}${COST_CENTERS_PATH}`} id={bulkFormId(BULK)} className="contents">
          {filters.search ? <input type="hidden" name="search" value={filters.search} /> : null}
          {filters.hide.length ? (
            <input type="hidden" name="hide" value={filters.hide.join(",")} />
          ) : null}
          {filters.page > 1 ? (
            <input type="hidden" name="page" value={String(filters.page)} />
          ) : null}
          <button
            type="submit"
            data-bulk-delete="true"
            className="hidden h-11 items-center gap-2 rounded-lg border border-border bg-card px-5 text-sm font-medium text-destructive group-has-[[data-bulk]:checked]/cost-centers:inline-flex hover:bg-destructive/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <TrashIcon className="size-4" />
            {t("delete.selected")}
          </button>
        </Form>
        <ColumnsMenu
          columns={COST_CENTER_COLUMNS}
          hidden={filters.hide}
          label={(column) => t(`columns.${column}`)}
          hrefOf={(column) =>
            costCentersHref({ ...filters, hide: toggledCostCenterColumns(filters.hide, column) })
          }
        />
        <Link
          href={costCentersHref(filters, { dialog: { type: "add" } })}
          scroll={false}
          data-add="cost-center"
          className={cn(primaryLink, "h-11 px-5")}
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
        <ExportMenu
          head={shown.map((c) => t(`columns.${c}`))}
          body={rows.map((row) => shown.map((c) => cellText(row, c)))}
          fileName="cost-centers"
          labels={{
            menu: t("export.menu"),
            print: t("export.print"),
            excel: t("export.excel"),
            copy: t("export.copy"),
            copied: t("export.copied"),
          }}
        />
      </div>
    </section>
  );
}

export function CostCentersCard({
  list,
  filters,
}: {
  list: CostCentersPage;
  filters: CostCenterFilters;
}) {
  const t = useTranslations(NS);
  const filtered = Boolean(filters.search);
  return (
    <section
      aria-labelledby="cost-centers-card-title"
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id="cost-centers-card-title" className="text-base font-bold text-foreground">
          {t("title")}
        </h2>
        <span className="text-xs text-muted-foreground" data-cost-centers-total>
          {t("count", { count: list.total })}
        </span>
      </header>
      {list.rows.length === 0 ? (
        <EmptyState
          icon={<CostCenterIcon className="size-6" />}
          title={filtered ? t("empty.filteredTitle") : t("empty.title")}
          body={filtered ? t("empty.filteredBody") : t("empty.body")}
          action={
            filtered ? (
              <Link
                href={costCentersHref({ ...noCostCenterFilters, hide: filters.hide })}
                className={cn(outlineLink, "mt-2")}
              >
                {t("empty.clear")}
              </Link>
            ) : (
              <Link
                href={costCentersHref(filters, { dialog: { type: "add" } })}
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
          <CostCentersTable rows={list.rows} filters={filters} />
        </div>
      )}
      <Pager
        page={list.page}
        lastPage={list.lastPage}
        shown={t("shown", { count: list.rows.length, total: list.total })}
        hrefOf={(page) => costCentersHref({ ...filters, page })}
      />
    </section>
  );
}

function CostCentersTable({
  rows,
  filters,
}: {
  rows: CostCenterRow[];
  filters: CostCenterFilters;
}) {
  const t = useTranslations(NS);
  const show = (column: CostCenterColumn) => !filters.hide.includes(column);
  return (
    <table className="w-full min-w-[40rem] border-collapse">
      <thead className="bg-muted/40">
        <tr>
          <th scope="col" className={cn(headCell, "w-12")}>
            <SelectAll kind={BULK} label={t("selectAll")} />
          </th>
          {COST_CENTER_COLUMNS.filter(show).map((column) => (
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
        {rows.map((row) => (
          <tr key={row.id} data-row={row.id} className="border-t border-border">
            <td className={bodyCell}>
              <input
                type="checkbox"
                name="delete"
                value={row.id}
                form={bulkFormId(BULK)}
                data-bulk="true"
                aria-label={t("selectRow", { name: row.name })}
                className="size-4 cursor-pointer rounded border-border accent-primary"
              />
            </td>
            {COST_CENTER_COLUMNS.filter(show).map((column) => (
              <td
                key={column}
                data-cell={column}
                className={cn(
                  bodyCell,
                  column === "number" && "font-bold text-primary",
                  column === "name" && "font-bold",
                )}
              >
                <span dir={column === "number" || column === "code" ? "ltr" : undefined}>
                  {cellText(row, column)}
                </span>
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

function RowMenu({ row, filters }: { row: CostCenterRow; filters: CostCenterFilters }) {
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
            href={costCentersHref(filters, { dialog: { type: "edit", id: row.id } })}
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
            href={costCentersHref(filters, { dialog: { type: "delete", ids: [row.id] } })}
            scroll={false}
            className={cn(menuItem, "text-destructive")}
            data-action="delete"
          >
            <TrashIcon className="size-4" />
            {t("delete.action")}
          </Link>
        </li>
      </ul>
    </Dropdown>
  );
}

export function CostCentersError({ filters }: { filters: CostCenterFilters }) {
  const t = useTranslations(NS);
  return <ErrorCard title={t("error")} retryHref={costCentersHref(filters)} />;
}

export function CostCentersNotice({
  notice,
  filters,
}: {
  notice: CostCenterNotice;
  filters: CostCenterFilters;
}) {
  const t = useTranslations(NS);
  return (
    <NoticeBar
      notice={notice}
      text={t(`notice.${notice}`)}
      failed={notice === "delete_failed"}
      closeHref={costCentersHref(filters)}
    />
  );
}

const DELETE_CANCEL_ID = "cost-center-delete-cancel";

/** "Delete this cost center?" (design A26) over the list, when the URL has `?delete=`. */
export function CostCenterDeleteDialog({
  ids,
  filters,
}: {
  ids: string[];
  filters: CostCenterFilters;
}) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const closeHref = costCentersHref(filters);
  const many = ids.length > 1;
  return (
    <PromoOverlay closeHref={closeHref} focusId={DELETE_CANCEL_ID} dialog="delete">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="cost-center-delete-title"
        aria-describedby="cost-center-delete-body"
        className="relative flex w-full max-w-sm flex-col items-center gap-3 rounded-xl bg-card p-6 text-center text-card-foreground shadow-xl"
      >
        <Link
          href={closeHref}
          scroll={false}
          aria-label={t("close")}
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
        <h2 id="cost-center-delete-title" className="text-lg font-bold text-foreground">
          {many ? t("delete.manyTitle", { count: ids.length }) : t("delete.title")}
        </h2>
        <p id="cost-center-delete-body" className="text-sm text-muted-foreground">
          {many ? t("delete.manyBody") : t("delete.body")}
        </p>
        <form
          action={deleteCostCentersAction}
          className="mt-2 flex w-full flex-col gap-2 sm:flex-row"
        >
          <input type="hidden" name="locale" value={locale} />
          {ids.map((id) => (
            <input key={id} type="hidden" name="id" value={id} />
          ))}
          <input type="hidden" name="back" value={closeHref} />
          <button
            type="submit"
            data-confirm-delete="true"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-destructive px-4 text-sm font-bold text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("confirm")}
          </button>
          <Link
            id={DELETE_CANCEL_ID}
            href={closeHref}
            scroll={false}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("cancel")}
          </Link>
        </form>
      </div>
    </PromoOverlay>
  );
}
