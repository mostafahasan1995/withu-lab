import { cn } from "@withu/ui";
import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { EyeIcon } from "@/components/business/customers/customer-icons";
import { ChevronEndIcon, SearchIcon, WalletIcon } from "@/components/business/icons";
import { headCell } from "@/components/business/pricing/promo-list";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import {
  noPaymentFilters,
  paymentsHref,
  paymentsRoute,
  type PaymentFilters,
  type PaymentPage,
} from "@/lib/business/payments";
import type { PaymentRow } from "@/lib/business/payments-rows";
import { pageWindow } from "@/lib/business/query";
import { paymentHref } from "@/lib/business/routes";
import { MethodLabel, PaymentStatusPill, riyals } from "./payments-parts";

/** Title and breadcrumb of the list ("المدفوعات"). */
export function PaymentsHeader() {
  const t = useTranslations("web.business.payments");
  return (
    <header className="flex flex-col gap-2 print:hidden">
      <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t("title")}</h1>
      <nav aria-label={t("breadcrumb")}>
        <ol className="flex items-center gap-2 text-sm text-muted-foreground">
          <li aria-current="page">{t("title")}</li>
        </ol>
      </nav>
    </header>
  );
}

/** The search box (a GET form, so it works without JavaScript). */
export function PaymentsSearch({ filters }: { filters: PaymentFilters }) {
  const t = useTranslations("web.business.payments");
  const locale = useLocale();
  return (
    <Form
      action={`/${locale}${paymentsRoute}`}
      role="search"
      className="relative w-full sm:max-w-md print:hidden"
    >
      <label htmlFor="payments-search" className="sr-only">
        {t("search")}
      </label>
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
      />
      <input
        id="payments-search"
        type="search"
        name="search"
        maxLength={50}
        defaultValue={filters.search ?? ""}
        placeholder={t("search")}
        className="h-11 w-full rounded-lg border border-border bg-card ps-10 pe-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </Form>
  );
}

const listDay = (day: string | null) => day ?? "-";
const refText = (row: PaymentRow) => row.trxRef ?? "-";

type Column = {
  key: string;
  cell: (row: PaymentRow) => ReactNode;
  wrap?: boolean;
};

function columns(): Column[] {
  return [
    {
      key: "ref",
      cell: (r) => (
        <Link
          href={paymentHref(r.id)}
          dir="ltr"
          data-ref={r.id}
          className="font-bold text-primary hover:underline"
        >
          {refText(r)}
        </Link>
      ),
    },
    {
      key: "party",
      cell: (r) => <span className="font-bold text-foreground">{r.party ?? "-"}</span>,
      wrap: true,
    },
    { key: "phone", cell: (r) => <span dir="ltr">{r.phone ?? "-"}</span> },
    { key: "description", cell: (r) => r.description ?? "-", wrap: true },
    {
      key: "amountPaid",
      cell: (r) => (
        <span className="font-bold text-foreground" dir="ltr">
          {riyals(r.amountPaid)}
        </span>
      ),
    },
    { key: "remaining", cell: (r) => <span dir="ltr">{riyals(r.remaining)}</span> },
    { key: "method", cell: (r) => <MethodLabel method={r.method} /> },
    { key: "status", cell: (r) => <PaymentStatusPill status={r.status} /> },
    { key: "bookingDate", cell: (r) => <span dir="ltr">{listDay(r.bookingDate)}</span> },
  ];
}

/** The list card: title + count, the table and the pages (design A16 list). */
export function PaymentsList({
  list,
  filters,
}: {
  list: PaymentPage<PaymentRow>;
  filters: PaymentFilters;
}) {
  const t = useTranslations("web.business.payments");
  const cols = columns();
  return (
    <section
      aria-labelledby="payments-card-title"
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id="payments-card-title" className="text-base font-bold text-foreground">
          {t("title")}
        </h2>
        <span className="text-xs text-muted-foreground" data-payments-total>
          {t("count", { count: list.total })}
        </span>
      </header>

      {list.rows.length === 0 ? (
        <PaymentsEmpty filters={filters} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[64rem] border-collapse" data-payments-table>
            <thead className="bg-muted">
              <tr>
                {cols.map((column, i) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={cn(headCell, i === 0 && "ps-5 lg:ps-6")}
                  >
                    {t(`columns.${column.key}` as never)}
                  </th>
                ))}
                <th scope="col" className={cn(headCell, "w-20 pe-5 lg:pe-6 print:hidden")}>
                  {t("columns.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {list.rows.map((row) => (
                <tr
                  key={row.id}
                  data-row={row.id}
                  className="border-b border-border last:border-b-0"
                >
                  {cols.map((column, i) => (
                    <td
                      key={column.key}
                      data-cell={column.key}
                      className={cn(
                        "whitespace-nowrap px-4 py-4 text-sm text-muted-foreground",
                        i === 0 && "ps-5 lg:ps-6",
                        column.wrap && "min-w-28 max-w-72 whitespace-normal break-words",
                      )}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                  <td className="px-4 py-3 pe-5 lg:pe-6 print:hidden">
                    <Link
                      href={paymentHref(row.id)}
                      aria-label={t("viewLabel", { ref: row.trxRef ?? "" })}
                      data-view={row.id}
                      className="inline-flex size-9 items-center justify-center rounded-md text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <EyeIcon className="size-5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PaymentsFooter list={list} filters={filters} />
    </section>
  );
}

const pageButton =
  "inline-flex size-8 items-center justify-center rounded-md border text-sm font-medium";

/** "عرض X من أصل Y مدفوعات" and the page links. */
function PaymentsFooter({
  list,
  filters,
}: {
  list: PaymentPage<PaymentRow>;
  filters: PaymentFilters;
}) {
  const t = useTranslations("web.business.payments");
  const edge = (page: number, label: string, disabled: boolean, flip: boolean) => {
    const icon = (
      <ChevronEndIcon
        className={cn("size-4", flip ? "rotate-180 rtl:rotate-0" : "rtl:rotate-180")}
      />
    );
    return disabled ? (
      <span
        aria-disabled="true"
        aria-label={label}
        className={cn(pageButton, "border-border text-muted-foreground opacity-50")}
      >
        {icon}
      </span>
    ) : (
      <Link
        href={paymentsHref({ ...filters, page })}
        aria-label={label}
        className={cn(pageButton, "border-border text-foreground hover:bg-accent")}
      >
        {icon}
      </Link>
    );
  };
  return (
    <div className="flex flex-col items-center gap-3 border-t border-border px-5 py-4 sm:flex-row sm:justify-between lg:px-6 print:hidden">
      <p className="text-xs text-muted-foreground" data-payments-shown>
        {t("shown", { count: list.rows.length, total: list.total })}
      </p>
      <nav aria-label={t("pagination.label")} className="flex items-center gap-1">
        {edge(list.page - 1, t("pagination.previous"), list.page <= 1, true)}
        <ol className="flex items-center gap-1">
          {pageWindow(list.page, list.lastPage).map((page, i) =>
            page === null ? (
              <li
                key={`gap-${i}`}
                aria-hidden="true"
                className="px-1 text-sm text-muted-foreground"
              >
                …
              </li>
            ) : (
              <li key={page}>
                <Link
                  href={paymentsHref({ ...filters, page })}
                  aria-label={t("pagination.page", { page })}
                  aria-current={page === list.page ? "page" : undefined}
                  className={cn(
                    pageButton,
                    page === list.page
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border text-foreground hover:bg-accent",
                  )}
                >
                  {page}
                </Link>
              </li>
            ),
          )}
        </ol>
        {edge(list.page + 1, t("pagination.next"), list.page >= list.lastPage, false)}
      </nav>
    </div>
  );
}

/** No payment to list: a first-time note, or a hint to change the search. */
function PaymentsEmpty({ filters }: { filters: PaymentFilters }) {
  const t = useTranslations("web.business.payments");
  const filtered = Boolean(filters.search);
  return (
    <div data-state="empty" className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="flex size-12 items-center justify-center rounded-lg bg-accent text-primary">
        <WalletIcon className="size-6" />
      </span>
      <p className="font-bold text-foreground">
        {filtered ? t("empty.filteredTitle") : t("empty.title")}
      </p>
      <p className="max-w-md text-sm text-muted-foreground">
        {filtered ? t("empty.filteredBody") : t("empty.body")}
      </p>
      {filtered ? (
        <Link href={paymentsHref(noPaymentFilters)} className={cn(outlineLink, "mt-2")}>
          {t("empty.clear")}
        </Link>
      ) : null}
    </div>
  );
}

/** The backend failed: say so and offer the same URL again. */
export function PaymentsError({ filters }: { filters: PaymentFilters }) {
  const t = useTranslations("web.business.payments");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t("error")}</p>
      <p className="text-sm text-muted-foreground">{t("errorBody")}</p>
      <Link href={paymentsHref(filters)} className={cn(primaryLink, "mt-2")}>
        {t("retry")}
      </Link>
    </section>
  );
}
