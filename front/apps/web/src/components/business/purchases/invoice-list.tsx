import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { KebabIcon, TrashIcon } from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { ExportMenu } from "@/components/business/hr-records/export-menu";
import { CloseIcon, PencilIcon, PlusIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/business/format";
import { deleteInvoiceAction } from "@/lib/business/purchases-actions";
import {
  INVOICE_COLUMNS,
  NEW_PURCHASE_PATH,
  RETURNED_PATH,
  basePath,
  editInvoicePath,
  formatAmount,
  invoicePath,
  invoicesHref,
  isEditable,
  noInvoiceFilters,
  toggledInvoiceColumns,
  type InvoiceColumn,
  type InvoiceFilters,
  type InvoiceKind,
  type InvoiceNotice,
  type InvoiceRow,
  type InvoicesPage,
} from "@/lib/business/purchases";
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
} from "./list-parts";
import { CartIcon, SwapIcon } from "./purchase-icons";

/**
 * The purchase invoices list (design business-purchases 00) and the returned invoices list
 * (01): search, columns, add, "الفواتير المرتجعة", the ⋮ menu (print / Excel / copy), the
 * table and pages. The readable id opens the invoice.
 */

const NS = "web.business.purchases";

/** Cell text of a column (also what the ⋮ menu exports). */
function cellText(row: InvoiceRow, column: InvoiceColumn, currency: string): string {
  switch (column) {
    case "number":
      return row.number ?? "-";
    case "invoiceNumber":
      return row.invoiceNumber || "-";
    case "amount":
      return formatAmount(row.amount, currency);
    case "balance":
      return formatAmount(row.balance, currency);
    case "date":
      return formatDay(row.date);
    case "dueDate":
      return formatDay(row.dueDate);
  }
}

export function InvoicesToolbar({
  kind,
  filters,
  rows,
}: {
  kind: InvoiceKind;
  filters: InvoiceFilters;
  /** The shown rows, for the ⋮ menu. */
  rows: InvoiceRow[];
}) {
  const t = useTranslations(NS);
  const tb = useTranslations("web.business");
  const shown = INVOICE_COLUMNS.filter((c) => !filters.hide.includes(c));
  const currency = tb("currency");
  return (
    <section
      aria-label={t("common.filtersLabel")}
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
    >
      <SearchBox
        id={`${kind}-search`}
        action={basePath(kind)}
        value={filters.search}
        hide={filters.hide}
      />
      <div className="flex flex-wrap items-center gap-3">
        <ColumnsMenu
          columns={INVOICE_COLUMNS}
          hidden={filters.hide}
          label={(column) => t(`columns.${column}`)}
          hrefOf={(column) =>
            invoicesHref(kind, { ...filters, hide: toggledInvoiceColumns(filters.hide, column) })
          }
        />
        <Link
          href={
            kind === "purchases" ? NEW_PURCHASE_PATH : invoicesHref(kind, filters, { add: true })
          }
          scroll={kind === "purchases"}
          data-add={kind}
          className={cn(primaryLink, "h-11 px-5")}
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
        {kind === "purchases" ? (
          <Link href={RETURNED_PATH} data-open="returned" className={toolLink}>
            <SwapIcon className="size-5 text-muted-foreground" />
            {t("returned.title")}
          </Link>
        ) : null}
        <ExportMenu
          head={shown.map((c) => t(`columns.${c}`))}
          body={rows.map((row) => shown.map((c) => cellText(row, c, currency)))}
          fileName={kind === "purchases" ? "purchase-invoices" : "returned-invoices"}
          labels={{
            menu: t("common.export.menu"),
            print: t("common.export.print"),
            excel: t("common.export.excel"),
            copy: t("common.export.copy"),
            copied: t("common.export.copied"),
          }}
        />
      </div>
    </section>
  );
}

export function InvoicesCard({
  kind,
  list,
  filters,
}: {
  kind: InvoiceKind;
  list: InvoicesPage;
  filters: InvoiceFilters;
}) {
  const t = useTranslations(NS);
  const tb = useTranslations("web.business");
  const title = kind === "purchases" ? t("title") : t("returned.title");
  const shown = INVOICE_COLUMNS.filter((c) => !filters.hide.includes(c));
  const currency = tb("currency");
  const filtered = Boolean(filters.search);
  return (
    <section
      aria-labelledby={`${kind}-card-title`}
      data-list={kind}
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id={`${kind}-card-title`} className="text-base font-bold text-foreground">
          {title}
        </h2>
      </header>
      {list.rows.length === 0 ? (
        <EmptyState
          icon={
            kind === "purchases" ? <CartIcon className="size-6" /> : <SwapIcon className="size-6" />
          }
          title={filtered ? t("empty.filteredTitle") : t(`empty.${kind}Title`)}
          body={filtered ? t("empty.filteredBody") : t(`empty.${kind}Body`)}
          action={
            filtered ? (
              <Link
                href={invoicesHref(kind, { ...noInvoiceFilters, hide: filters.hide })}
                className={cn(outlineLink, "mt-2")}
              >
                {t("empty.clear")}
              </Link>
            ) : (
              <Link
                href={
                  kind === "purchases"
                    ? NEW_PURCHASE_PATH
                    : invoicesHref(kind, filters, { add: true })
                }
                scroll={kind === "purchases"}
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
          <table className="w-full min-w-[50rem] border-collapse">
            <thead className="bg-muted/40">
              <tr>
                {shown.map((column) => (
                  <th key={column} scope="col" className={headCell} data-col={column}>
                    {t(`columns.${column}`)}
                  </th>
                ))}
                {kind === "purchases" ? (
                  <th scope="col" className={cn(headCell, "w-16")}>
                    {t("columns.actions")}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {list.rows.map((row) => (
                <tr key={row.id} data-row={row.id} className="border-t border-border">
                  {shown.map((column) =>
                    column === "number" ? (
                      <td key={column} className={bodyCell}>
                        <Link
                          href={invoicePath(row.id)}
                          dir="ltr"
                          data-open-invoice={row.number ?? row.id}
                          className="font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {row.number ? `#${row.number}` : "-"}
                        </Link>
                      </td>
                    ) : (
                      <td
                        key={column}
                        data-cell={column}
                        className={cn(
                          bodyCell,
                          column === "amount" || column === "balance" ? "font-bold" : undefined,
                          column === "date" || column === "dueDate"
                            ? "text-muted-foreground"
                            : undefined,
                        )}
                      >
                        <span dir={column === "invoiceNumber" ? undefined : "ltr"}>
                          {cellText(row, column, currency)}
                        </span>
                      </td>
                    ),
                  )}
                  {kind === "purchases" ? (
                    <td className={bodyCell}>
                      <RowMenu row={row} filters={filters} />
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager
        page={list.page}
        lastPage={list.lastPage}
        shown={t(`${kind === "purchases" ? "shown" : "returned.shown"}`, {
          count: list.rows.length,
          total: list.total,
        })}
        hrefOf={(page) => invoicesHref(kind, { ...filters, page })}
      />
    </section>
  );
}

export function InvoicesError({ kind, filters }: { kind: InvoiceKind; filters: InvoiceFilters }) {
  const t = useTranslations(NS);
  return <ErrorCard title={t(`error.${kind}`)} retryHref={invoicesHref(kind, filters)} />;
}

export function InvoicesNotice({
  kind,
  notice,
  filters,
}: {
  kind: InvoiceKind;
  notice: InvoiceNotice;
  filters: InvoiceFilters;
}) {
  const t = useTranslations(NS);
  return (
    <NoticeBar
      notice={notice}
      failed={notice.startsWith("delete_")}
      text={notice === "created" ? t(`notice.${kind}.created`) : t(`notice.${notice}`)}
      closeHref={invoicesHref(kind, filters)}
    />
  );
}

/**
 * ⋮ of a purchase invoice: edit (the add page with its values) and delete. Once a payment was
 * made on the invoice both are shown disabled with the reason (the backend refuses them).
 */
function RowMenu({ row, filters }: { row: InvoiceRow; filters: InvoiceFilters }) {
  const t = useTranslations(NS);
  const editable = isEditable(row);
  const locked = cn(menuItem, "cursor-not-allowed opacity-50 hover:bg-transparent");
  return (
    <Dropdown
      testId={`actions-${row.id}`}
      summaryLabel={t("actions.of", { number: row.number ?? row.invoiceNumber })}
      summaryClassName="size-9 justify-center rounded-md text-muted-foreground hover:bg-accent"
      panelClassName="end-0 mt-1"
      summary={<KebabIcon className="size-5" />}
    >
      <ul className="flex flex-col">
        <li>
          {editable ? (
            <Link href={editInvoicePath(row.id)} className={menuItem} data-action="edit">
              <PencilIcon className="size-4 text-info" />
              {t("actions.edit")}
            </Link>
          ) : (
            <span aria-disabled="true" className={locked} data-action="edit" data-locked="true">
              <PencilIcon className="size-4" />
              {t("actions.edit")}
            </span>
          )}
        </li>
        <li>
          {editable ? (
            <Link
              href={invoicesHref("purchases", filters, { delete: row.id })}
              scroll={false}
              className={cn(menuItem, "text-destructive")}
              data-action="delete"
            >
              <TrashIcon className="size-4" />
              {t("actions.delete")}
            </Link>
          ) : (
            <span aria-disabled="true" className={locked} data-action="delete" data-locked="true">
              <TrashIcon className="size-4" />
              {t("actions.delete")}
            </span>
          )}
        </li>
        {editable ? null : (
          <li
            className="w-56 px-2.5 py-1.5 text-xs leading-5 whitespace-normal text-muted-foreground"
            data-locked-note
          >
            {t("actions.locked")}
          </li>
        )}
      </ul>
    </Dropdown>
  );
}

const DELETE_CANCEL_ID = "invoice-delete-cancel";

/** "Delete this invoice?" over the purchase list, when the URL has `?delete=<id>`. */
export function InvoiceDeleteDialog({ id, filters }: { id: string; filters: InvoiceFilters }) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const closeHref = invoicesHref("purchases", filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId={DELETE_CANCEL_ID} dialog="delete">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="invoice-delete-title"
        aria-describedby="invoice-delete-body"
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
        <h2 id="invoice-delete-title" className="text-lg font-bold text-foreground">
          {t("delete.title")}
        </h2>
        <p id="invoice-delete-body" className="text-sm text-muted-foreground">
          {t("delete.body")}
        </p>
        <form action={deleteInvoiceAction} className="mt-2 flex w-full flex-col gap-2 sm:flex-row">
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
