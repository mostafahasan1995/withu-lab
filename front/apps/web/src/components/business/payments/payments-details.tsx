import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ChevronEndIcon } from "@/components/business/icons";
import { ReceiptIcon } from "@/components/business/shell/nav-icons";
import { Link } from "@/i18n/navigation";
import { paymentsRoute } from "@/lib/business/payments";
import type { PaymentDetails } from "@/lib/business/payments-rows";
import { CopyReference } from "./copy-reference";
import { DownloadReceiptButton } from "./download-receipt";
import { PersonIcon } from "./payment-icons";
import { MethodLabel, PaymentStatusPill, riyals } from "./payments-parts";

/** Title of the details page with a back button and the breadcrumb under it. */
function PaymentsSubHeader() {
  const t = useTranslations("web.business.payments");
  return (
    <header className="flex flex-col gap-2 print:hidden">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t("title")}</h1>
        <Link
          href={paymentsRoute}
          aria-label={t("back")}
          data-back
          className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronEndIcon className="size-4 rtl:rotate-180" />
        </Link>
      </div>
      <nav aria-label={t("breadcrumb")}>
        <ol className="flex items-center gap-2 text-sm text-muted-foreground">
          <li>
            <Link href={paymentsRoute} className="hover:text-foreground">
              {t("title")}
            </Link>
          </li>
          <li aria-hidden="true" className="size-1 rounded-full bg-muted-foreground" />
          <li aria-current="page">{t("title")}</li>
        </ol>
      </nav>
    </header>
  );
}

/** One labelled field of the "البيانات" card. */
function DataField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-bold text-foreground">{children}</span>
    </div>
  );
}

const progressOf = (p: PaymentDetails) => {
  const total = p.total ?? 0;
  const paid = p.amountPaid ?? 0;
  if (total <= 0) return paid > 0 ? 100 : 0;
  return Math.max(0, Math.min(100, Math.round((paid / total) * 100)));
};

/** One customer payment (design A16 details): the summary card and the data card. */
export function PaymentDetailsView({ payment }: { payment: PaymentDetails }) {
  const t = useTranslations("web.business.payments.details");
  const progress = progressOf(payment);
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-page="payment-details">
      <PaymentsSubHeader />

      <div data-cards className="flex flex-col gap-6 lg:flex-row lg:items-start print:hidden">
        {/* البيانات (wider) */}
        <section
          aria-label={t("dataTitle")}
          className="flex-1 rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm lg:p-7"
        >
          <div className="mb-5 flex items-center gap-2">
            <span aria-hidden="true" className="h-5 w-1 rounded-full bg-primary" />
            <h2 className="text-base font-bold text-foreground">{t("dataTitle")}</h2>
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-border pb-5">
            <DataField label={t("party")}>{payment.party ?? "-"}</DataField>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
              <PersonIcon className="size-5" />
            </span>
          </div>

          <div className="border-b border-border py-5">
            <DataField label={t("description")}>
              <span className="font-normal leading-relaxed">{payment.description ?? "-"}</span>
            </DataField>
          </div>

          <div className="grid gap-5 border-b border-border py-5 sm:grid-cols-2">
            <DataField label={t("reference")}>
              {payment.transferReference ? (
                <CopyReference value={payment.transferReference} />
              ) : (
                "-"
              )}
            </DataField>
            <DataField label={t("bookingDate")}>
              <span dir="ltr">{detailDay(payment.bookingDate)}</span>
            </DataField>
          </div>

          <div className="grid gap-5 pt-5 sm:grid-cols-2">
            <DataField label={t("method")}>
              <MethodLabel method={payment.method} />
            </DataField>
            <DataField label={t("phone")}>
              <span dir="ltr">{payment.phone ?? "-"}</span>
            </DataField>
          </div>
        </section>

        {/* Summary (narrower) */}
        <section
          aria-label={t("summary")}
          className="flex w-full flex-col gap-5 overflow-hidden rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm lg:w-[22rem] lg:p-6"
        >
          <span aria-hidden="true" className="-mx-5 -mt-5 h-1.5 bg-primary lg:-mx-6 lg:-mt-6" />
          <div className="flex items-center justify-between gap-3">
            <PaymentStatusPill status={payment.status} dot />
            <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-primary">
              <ReceiptIcon className="size-5" />
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">{t("amountPaid")}</span>
            <span className="text-3xl font-extrabold text-primary" dir="ltr" data-amount-paid>
              {riyals(payment.amountPaid)}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-foreground" dir="ltr" data-remaining>
                {riyals(payment.remaining)}
              </span>
              <span className="text-xs text-muted-foreground">{t("remaining")}</span>
            </div>
          </div>

          <div className="mt-auto border-t border-border pt-5">
            <DownloadReceiptButton />
          </div>
        </section>
      </div>

      <ReceiptPrintable payment={payment} />
    </div>
  );
}

const detailDay = (day: string | null) => {
  const match = day ? /^(\d{4})-(\d{2})-(\d{2})/.exec(day) : null;
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "-";
};

/** Print-only receipt ("الإشعار"): the browser prints this alone (everything else is print:hidden). */
function ReceiptPrintable({ payment }: { payment: PaymentDetails }) {
  const t = useTranslations("web.business.payments.details");
  const row = (label: string, value: ReactNode) => (
    <div className="flex items-center justify-between gap-4 border-b border-border py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-bold text-foreground">{value}</span>
    </div>
  );
  return (
    <div data-receipt className="hidden text-foreground print:block print:p-6">
      <h2 className="mb-1 text-xl font-extrabold">{t("receiptTitle")}</h2>
      <p className="mb-5 text-sm text-muted-foreground">{payment.trxRef ?? ""}</p>
      {row(t("party"), payment.party ?? "-")}
      {row(t("phone"), <span dir="ltr">{payment.phone ?? "-"}</span>)}
      {row(t("description"), payment.description ?? "-")}
      {row(t("method"), <MethodLabel method={payment.method} />)}
      {row(t("reference"), <span dir="ltr">{payment.transferReference ?? "-"}</span>)}
      {row(t("bookingDate"), <span dir="ltr">{detailDay(payment.bookingDate)}</span>)}
      {row(t("amountPaid"), <span dir="ltr">{riyals(payment.amountPaid)}</span>)}
      {row(t("remaining"), <span dir="ltr">{riyals(payment.remaining)}</span>)}
    </div>
  );
}

/** Another owner's id, an unknown id, or a backend failure. */
export function PaymentMissing({ state }: { state: "not_found" | "error" }) {
  const t = useTranslations("web.business.payments");
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <PaymentsSubHeader />
      <section
        role={state === "error" ? "alert" : "status"}
        data-state={state}
        className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card px-6 py-16 text-center"
      >
        <p className="font-bold text-foreground">
          {state === "error" ? t("error") : t("notFound")}
        </p>
        <p className="text-sm text-muted-foreground">
          {state === "error" ? t("errorBody") : t("notFoundBody")}
        </p>
        <Link
          href={paymentsRoute}
          className="mt-2 inline-flex h-11 items-center rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:opacity-90"
        >
          {t("backToList")}
        </Link>
      </section>
    </div>
  );
}
