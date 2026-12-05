import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { PlusIcon } from "@/components/business/icons";
import { ExportMenu } from "@/components/business/hr-records/export-menu";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/business/format";
import {
  INVOICE_COLUMNS,
  NEW_PURCHASE_PATH,
  RETURNED_PATH,
  basePath,
  formatAmount,
  invoicePath,
  invoicesHref,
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
        <div className="overflow-x-auto">
          <table className="w-full min-w-[50rem] border-collapse">
            <thead className="bg-muted/40">
              <tr>
                {shown.map((column) => (
                  <th key={column} scope="col" className={headCell} data-col={column}>
                    {t(`columns.${column}`)}
                  </th>
                ))}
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
      failed={false}
      text={t(`notice.${kind}.${notice}`)}
      closeHref={invoicesHref(kind, filters)}
    />
  );
}
