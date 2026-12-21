import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { KebabIcon } from "@/components/business/contracts/contract-icons";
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
  Pager,
} from "@/components/business/customers/list-parts";
import { PlusIcon } from "@/components/business/icons";
import { tones, type Tone } from "@/components/business/panel";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import {
  canPay,
  eInvoiceHref,
  eInvoicesHref,
  INVOICE_COLUMNS,
  INVOICE_SEARCH_MAX,
  invoiceListHref,
  newEInvoiceHref,
  noInvoiceFilters,
  toggledInvoiceColumns,
  type InvoiceColumn,
  type InvoiceFilters,
  type InvoiceNotice,
  type InvoiceRecord,
  type InvoicesPage,
  type InvoiceStatus,
} from "@/lib/business/e-invoices";
import { CoinIcon, InvoiceIcon, LinesIcon } from "./finance-icons";

/**
 * The e-invoice list (design business-invoices 0): search, columns, "add invoice", the table
 * with a row menu (details, record a payment) and the pages. The payment dialog is `?pay=<id>`.
 */

const amountFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** `10.00 SAR` (the design's amounts); "-" without one. */
export function Amount({ value, strong = false }: { value: number | null; strong?: boolean }) {
  const t = useTranslations("web.business");
  return (
    <span dir="ltr" className={cn("whitespace-nowrap", strong && "font-bold text-foreground")}>
      {value === null ? "-" : `${amountFormat.format(value)} ${t("currency")}`}
    </span>
  );
}

const statusTone: Record<InvoiceStatus, Tone> = {
  paid: "success",
  unpaid: "attention",
  partiallyPaid: "info",
  deferredPayment: "primary",
  cancelled: "danger",
};

export function StatusBadge({ status }: { status: InvoiceStatus | null }) {
  const t = useTranslations("web.business.eInvoices.statuses");
  if (!status) return <span>-</span>;
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-bold whitespace-nowrap",
        tones[statusTone[status]],
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {t(status)}
    </span>
  );
}

export function InvoiceToolbar({ filters }: { filters: InvoiceFilters }) {
  const t = useTranslations("web.business.eInvoices");
  const locale = useLocale();
  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      {/* Keyed by the search: after "clear" or any link to the list, the box shows what the
          table is filtered by (an uncontrolled input keeps its old text otherwise). */}
      <ListSearch
        key={filters.q ?? ""}
        action={`/${locale}${eInvoicesHref}`}
        id="invoice-search"
        name="q"
        value={filters.q}
        label={t("search")}
        maxLength={INVOICE_SEARCH_MAX}
        keep={filters.hide.length ? { hide: filters.hide.join(",") } : {}}
      />
      <div className="flex flex-wrap items-center gap-3">
        <ColumnsMenu
          columns={INVOICE_COLUMNS.map((column) => ({
            key: column,
            label: t(`columns.${column}`),
            shown: !filters.hide.includes(column),
            href: invoiceListHref({
              ...filters,
              hide: toggledInvoiceColumns(filters.hide, column),
            }),
          }))}
        />
        <Link href={newEInvoiceHref} data-add="invoice" className={cn(primaryLink, "h-11 px-5")}>
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      </div>
    </section>
  );
}

function RowMenu({ row, filters }: { row: InvoiceRecord; filters: InvoiceFilters }) {
  const t = useTranslations("web.business.eInvoices.actions");
  return (
    <Dropdown
      testId={`invoice-${row.id}`}
      summaryLabel={t("menu", { number: row.number ?? "" })}
      summaryClassName="size-9 justify-center rounded-md text-muted-foreground hover:bg-accent"
      panelClassName="end-0 mt-1"
      summary={<KebabIcon className="size-5" />}
    >
      <ul className="flex flex-col">
        <li>
          <Link href={eInvoiceHref(row.id)} className={menuItem} data-action="details">
            <LinesIcon className="size-4 text-foreground" />
            {t("details")}
          </Link>
        </li>
        {canPay(row) ? (
          <li>
            <Link
              href={invoiceListHref(filters, { pay: row.id })}
              scroll={false}
              className={menuItem}
              data-action="pay"
            >
              <CoinIcon className="size-4 text-foreground" />
              {t("pay")}
            </Link>
          </li>
        ) : null}
      </ul>
    </Dropdown>
  );
}

export function InvoiceTable({ list, filters }: { list: InvoicesPage; filters: InvoiceFilters }) {
  const t = useTranslations("web.business.eInvoices");
  const columns = INVOICE_COLUMNS.filter((column) => !filters.hide.includes(column));
  const cells: Record<InvoiceColumn, (row: InvoiceRecord) => React.ReactNode> = {
    customer: (row) => <span className="font-bold text-foreground">{row.customer ?? "-"}</span>,
    type: (row) => (
      <span className="font-bold text-foreground">{row.type ? t(`types.${row.type}`) : "-"}</span>
    ),
    date: (row) => (
      <span dir="ltr" className="text-foreground">
        {row.date ?? "-"}
      </span>
    ),
    total: (row) => <Amount value={row.total} strong />,
    balance: (row) => <Amount value={row.balance} strong />,
    partial: (row) => <Amount value={row.partial} strong />,
    status: (row) => <StatusBadge status={row.status} />,
  };
  return (
    <table className="w-full min-w-[64rem] border-collapse" data-table="e-invoices">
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
          <tr key={row.id} className="border-t border-border" data-row={row.id}>
            <td className={bodyCell}>
              <Link
                href={eInvoiceHref(row.id)}
                dir="ltr"
                className="font-bold text-primary hover:underline"
              >
                {row.number ? `#${row.number}` : "-"}
              </Link>
            </td>
            {columns.map((column) => (
              <td key={column} className={bodyCell} data-col={column}>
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

export function InvoiceCard({ list, filters }: { list: InvoicesPage; filters: InvoiceFilters }) {
  const t = useTranslations("web.business.eInvoices");
  const tc = useTranslations("web.business.pricing.common.filters");
  return (
    <ListCard
      id="e-invoices"
      title={t("title")}
      count={t("count", { count: list.total })}
      footer={
        <Pager
          page={list.page}
          lastPage={list.lastPage}
          shown={t("shown", { count: list.rows.length, total: list.total })}
          hrefOf={(page) => invoiceListHref({ ...filters, page })}
        />
      }
    >
      {list.rows.length === 0 ? (
        <ListEmpty
          icon={<InvoiceIcon className="size-6" />}
          title={filters.q ? t("empty.filteredTitle") : t("empty.title")}
          body={filters.q ? t("empty.filteredBody") : t("empty.body")}
          action={
            filters.q ? (
              <Link
                href={invoiceListHref({ ...noInvoiceFilters, hide: filters.hide })}
                className={cn(outlineLink, "mt-2")}
              >
                {tc("clear")}
              </Link>
            ) : (
              <Link href={newEInvoiceHref} className={cn(primaryLink, "mt-2")}>
                <PlusIcon className="size-4" />
                {t("add")}
              </Link>
            )
          }
        />
      ) : (
        <div className="overflow-x-auto xl:overflow-visible">
          <InvoiceTable list={list} filters={filters} />
        </div>
      )}
    </ListCard>
  );
}

export function InvoiceError({ filters }: { filters: InvoiceFilters }) {
  const t = useTranslations("web.business.eInvoices");
  return <ListError title={t("error")} retryHref={invoiceListHref(filters)} />;
}

export function InvoiceNoticeBanner({ notice }: { notice: InvoiceNotice }) {
  const t = useTranslations("web.business.eInvoices.notice");
  return (
    <NoticeBanner
      notice={notice}
      failed={notice === "pay_failed" || notice === "not_found"}
      text={t(notice)}
    />
  );
}
