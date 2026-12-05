import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/business/format";
import {
  PURCHASES_PATH,
  formatAmount,
  type InvoiceDetails,
  type Option,
} from "@/lib/business/purchases";
import { bodyCell, headCell } from "./list-parts";

/**
 * One invoice (purchase or returned), read only: its data, its product lines and the totals
 * (the same summary as the add page). No design: the add page's layout is reused.
 */

const NS = "web.business.purchases.details";
const LINE_COLUMNS = [
  "product",
  "categoryName",
  "account",
  "count",
  "priceUnit",
  "discount",
  "tax",
  "total",
] as const;

export function InvoiceDetailsView({
  invoice,
  parentNumber,
  products,
  accounts,
}: {
  invoice: InvoiceDetails;
  /** Returned invoices: the readable id of the purchase invoice. */
  parentNumber: string | null;
  products: Option[];
  accounts: Option[];
}) {
  const t = useTranslations(NS);
  const tf = useTranslations("web.business.purchases.form");
  const tb = useTranslations("web.business");
  const currency = tb("currency");
  const nameOf = (list: Option[], id: string | null) =>
    (id && list.find((item) => item.id === id)?.label) || "-";
  const facts: [string, string, string][] = [
    ["number", t("number"), invoice.number ? `#${invoice.number}` : "-"],
    ["invoiceNumber", tf("fields.invoiceNumber"), invoice.invoiceNumber || "-"],
    ["type", t("type"), t(`types.${invoice.type}`)],
    ["supplier", tf("fields.supplier"), invoice.supplierName || "-"],
    ["paymentTerm", tf("fields.paymentTerm"), invoice.paymentTerm ?? "-"],
    ["releaseDate", tf("fields.releaseDate"), formatDay(invoice.date)],
    ["dueDate", tf("fields.dueDate"), formatDay(invoice.dueDate)],
    ["supplyDate", tf("fields.supplyDate"), formatDay(invoice.supplyDate)],
    ["balance", t("balance"), formatAmount(invoice.balance, currency)],
  ];
  if (invoice.type === "returned") {
    facts.splice(3, 0, [
      "parent",
      tf("fields.parentInvoice"),
      parentNumber ? `#${parentNumber}` : "-",
    ]);
  }
  return (
    <div
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]"
      data-invoice={invoice.id}
    >
      <div className="flex min-w-0 flex-col gap-6">
        <section
          aria-labelledby="details-data-title"
          className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-5"
        >
          <h2 id="details-data-title" className="text-base font-bold text-foreground">
            {tf("dataTitle")}
          </h2>
          <dl className="grid gap-4 sm:grid-cols-2">
            {facts.map(([key, label, value]) => (
              <div key={key} className="flex flex-col gap-1 rounded-lg bg-muted/50 px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-sm font-bold text-foreground" data-fact={key}>
                  <bdi>{value}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <section
          aria-labelledby="details-lines-title"
          className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
        >
          <h2
            id="details-lines-title"
            className="border-b border-border px-5 py-4 text-base font-bold text-foreground"
          >
            {tf("products")}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[50rem] border-collapse">
              <thead className="bg-muted/40">
                <tr>
                  {LINE_COLUMNS.map((column) => (
                    <th key={column} scope="col" className={headCell}>
                      {column === "tax"
                        ? t("vat")
                        : column === "total"
                          ? t("lineTotal")
                          : tf(`fields.${column}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {invoice.lines.map((line, index) => (
                  <tr key={index} data-detail-line={index} className="border-t border-border">
                    <td className={bodyCell}>{nameOf(products, line.productId)}</td>
                    <td className={bodyCell}>{line.categoryName || "-"}</td>
                    <td className={bodyCell}>{nameOf(accounts, line.accountId)}</td>
                    <td className={bodyCell}>
                      <span dir="ltr">{line.count}</span>
                    </td>
                    <td className={bodyCell}>
                      <span dir="ltr">{formatAmount(line.priceUnit, currency)}</span>
                    </td>
                    <td className={bodyCell}>
                      <span dir="ltr">{formatAmount(line.discount, currency)}</span>
                    </td>
                    <td className={bodyCell}>
                      <span dir="ltr">{formatAmount(line.vat, currency)}</span>
                    </td>
                    <td className={cn(bodyCell, "font-bold")}>
                      <span dir="ltr">{formatAmount(line.total, currency)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <aside
        aria-labelledby="details-summary-title"
        data-summary="true"
        className="flex flex-col gap-1 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm"
      >
        <h2
          id="details-summary-title"
          className="mb-2 flex h-11 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground"
        >
          {tf("summary.title")}
        </h2>
        {(
          [
            ["discount", invoice.totalDiscount],
            ["taxable", invoice.totalTaxable],
            ["vat", invoice.totalVat],
            ["total", invoice.amount],
          ] as const
        ).map(([key, value]) => (
          <p
            key={key}
            className={cn(
              "flex items-center justify-between gap-3 py-2.5",
              key === "total" ? "pt-3" : "border-b border-dashed border-border",
            )}
          >
            <span className="text-xs text-muted-foreground">{tf(`summary.${key}`)}</span>
            <span
              dir="ltr"
              data-total={key}
              className={cn(
                "shrink-0 font-bold whitespace-nowrap text-foreground",
                key === "total" ? "text-base" : "text-xs",
              )}
            >
              {formatAmount(value, currency)}
            </span>
          </p>
        ))}
      </aside>
    </div>
  );
}

/** The invoice is not the owner's (or gone), cannot be edited any more, or the backend failed. */
export function InvoiceProblem({
  state,
  retryHref,
}: {
  /** `locked`: a payment was made on it, so it can no longer be edited. */
  state: "not_found" | "error" | "locked";
  retryHref: string;
}) {
  const t = useTranslations(NS);
  return (
    <section
      role="alert"
      data-state={state}
      className="mx-auto flex max-w-xl flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t(`problem.${state}`)}</p>
      <Link
        href={state === "error" ? retryHref : PURCHASES_PATH}
        className={cn(primaryLink, "mt-2")}
      >
        {state === "error" ? t("problem.retry") : t("problem.back")}
      </Link>
    </section>
  );
}
