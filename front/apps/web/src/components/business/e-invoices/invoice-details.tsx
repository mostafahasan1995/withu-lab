import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { bodyCell, headCell } from "@/components/business/customers/list-parts";
import { primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import {
  canPay,
  invoiceListHref,
  noInvoiceFilters,
  type InvoiceRecord,
} from "@/lib/business/e-invoices";
import { CoinIcon, HashIcon, MailIcon, PersonIcon, PhoneIcon } from "./finance-icons";
import { Amount, StatusBadge } from "./invoice-list";

const card = "rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-dashed border-border py-2.5 last:border-b-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm font-bold text-foreground">{children}</dd>
    </div>
  );
}

/** The invoice page: its information, the customer, the lines and the totals. */
export function InvoiceDetails({ invoice }: { invoice: InvoiceRecord }) {
  const t = useTranslations("web.business.eInvoices");
  const discount =
    invoice.discountType === "percent" && invoice.discount ? `${invoice.discount}%` : null;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]" data-invoice={invoice.id}>
      <div className="flex min-w-0 flex-col gap-6">
        <section className={card} aria-labelledby="invoice-info-title">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 id="invoice-info-title" className="text-base font-bold text-foreground">
              {t("details.info")}
            </h2>
            <div className="flex items-center gap-3">
              <StatusBadge status={invoice.status} />
              {canPay(invoice) ? (
                <Link
                  href={invoiceListHref(noInvoiceFilters, { pay: invoice.id })}
                  className={primaryLink}
                  data-action="pay"
                >
                  <CoinIcon className="size-4" />
                  {t("actions.pay")}
                </Link>
              ) : null}
            </div>
          </div>
          <dl className="grid gap-x-8 sm:grid-cols-2">
            <Row label={t("columns.number")}>
              <span dir="ltr">{invoice.number ? `#${invoice.number}` : "-"}</span>
            </Row>
            <Row label={t("columns.type")}>{invoice.type ? t(`types.${invoice.type}`) : "-"}</Row>
            <Row label={t("form.fields.date")}>
              <span dir="ltr">{invoice.date ?? "-"}</span>
            </Row>
            <Row label={t("form.fields.supplyDate")}>
              <span dir="ltr">{invoice.supplyDate ?? "-"}</span>
            </Row>
            {invoice.coupon ? (
              <Row label={t("form.fields.coupon")}>
                <span dir="ltr">{invoice.coupon}</span>
              </Row>
            ) : null}
            {invoice.insurance ? (
              <Row label={t("form.fields.insurance")}>
                <Amount value={invoice.insurance} />
              </Row>
            ) : null}
          </dl>
        </section>

        <section className={cn(card, "p-0")} aria-labelledby="invoice-lines-title">
          <h2
            id="invoice-lines-title"
            className="px-5 pt-5 pb-3 text-base font-bold text-foreground"
          >
            {t("form.lines")}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] border-collapse" data-table="invoice-lines">
              <thead className="bg-muted/50">
                <tr>
                  {(["name", "category", "quantity", "unit", "price", "tax", "total"] as const).map(
                    (key) => (
                      <th key={key} scope="col" className={headCell}>
                        {t(`details.lineColumns.${key}`)}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {invoice.lines.map((line) => (
                  <tr key={line.id} className="border-t border-border" data-line={line.id}>
                    <td className={cn(bodyCell, "font-bold text-foreground")}>
                      {line.name ?? "-"}
                    </td>
                    <td className={bodyCell}>{line.category ?? "-"}</td>
                    <td className={bodyCell}>
                      <span dir="ltr">{line.quantity ?? "-"}</span>
                    </td>
                    <td className={bodyCell}>{line.unit ?? "-"}</td>
                    <td className={bodyCell}>
                      <Amount value={line.price} />
                    </td>
                    <td className={bodyCell}>
                      <span dir="ltr">
                        {line.taxPercent === null ? "-" : `${line.taxPercent}%`}
                      </span>
                    </td>
                    <td className={bodyCell}>
                      <Amount value={line.totalWithVat} strong />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <aside className="flex flex-col gap-6">
        <section className={card} aria-labelledby="invoice-client-title">
          <h2
            id="invoice-client-title"
            className="mb-2 rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-bold text-primary-foreground"
          >
            {t("form.clientCard")}
          </h2>
          <dl>
            <Row label={t("form.card.name")}>
              <span className="inline-flex items-center gap-1.5">
                <PersonIcon className="size-4 text-primary" />
                {invoice.customer ?? "-"}
              </span>
            </Row>
            <Row label={t("form.card.phone")}>
              <span dir="ltr" className="inline-flex items-center gap-1.5">
                <PhoneIcon className="size-4 text-primary" />
                {invoice.phone ?? "-"}
              </span>
            </Row>
            <Row label={t("form.card.email")}>
              <span dir="ltr" className="inline-flex items-center gap-1.5">
                <MailIcon className="size-4 text-primary" />
                {invoice.email ?? "-"}
              </span>
            </Row>
            <Row label={t("form.card.taxNumber")}>
              <span dir="ltr" className="inline-flex items-center gap-1.5">
                <HashIcon className="size-4 text-primary" />
                {invoice.taxNumber ?? "-"}
              </span>
            </Row>
          </dl>
        </section>
        <section className={card} aria-labelledby="invoice-summary-title">
          <h2
            id="invoice-summary-title"
            className="mb-2 rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-bold text-primary-foreground"
          >
            {t("form.summary.title")}
          </h2>
          <dl data-summary>
            <Row label={t("form.summary.discount")}>
              <span className="inline-flex items-center gap-1">
                <Amount value={invoice.totalDiscount} />
                {discount ? <span className="text-muted-foreground">({discount})</span> : null}
              </span>
            </Row>
            <Row label={t("form.summary.taxable")}>
              <Amount value={invoice.taxable} />
            </Row>
            <Row label={t("form.summary.vat")}>
              <Amount value={invoice.vat} />
            </Row>
            <Row label={t("form.summary.total")}>
              <Amount value={invoice.total} strong />
            </Row>
            <Row label={t("columns.partial")}>
              <Amount value={invoice.partial} />
            </Row>
            <Row label={t("columns.balance")}>
              <span data-balance>
                <Amount value={invoice.balance} strong />
              </span>
            </Row>
          </dl>
        </section>
      </aside>
    </div>
  );
}
