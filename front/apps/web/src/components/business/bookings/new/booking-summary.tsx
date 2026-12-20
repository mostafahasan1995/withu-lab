"use client";

import { useTranslations } from "next-intl";
import { BuildingIcon } from "@/components/business/icons";
import { paidOf, type BookingDraft, type BookingFormData } from "@/lib/business/booking-form";
import { money } from "@/lib/business/format";
import { FileIcon } from "../booking-icons";
import type { QuoteState } from "./booking-form";

function Row({
  label,
  value,
  field,
  strong,
}: {
  label: string;
  value: string;
  field?: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-sm" data-summary={field}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={strong ? "font-extrabold text-foreground" : "font-bold text-foreground"}
        dir="ltr"
      >
        {value}
      </dd>
    </div>
  );
}

const when = (value: string) => (value ? value.replace("T", " ") : "-");

/** "ملخص الحجز" beside the steps (designs 05-07): the draft and the backend's quote. */
export function BookingSummary({
  draft,
  data,
  quote,
}: {
  draft: BookingDraft;
  data: BookingFormData;
  quote: QuoteState;
}) {
  const t = useTranslations("web.business.bookings.form.summary");
  const kinds = useTranslations("web.business.bookings.rentKinds");
  const currency = useTranslations("web.business")("currencyShort");
  const units = data.units.filter((u) => draft.unitIds.includes(u.id));
  const property =
    units[0]?.propertyName ??
    data.units.find((u) => u.propertyId === draft.propertyId)?.propertyName;
  const q = quote.state === "ok" ? quote.quote : null;
  const paid = paidOf(draft);
  const final = q?.final ?? null;
  const remaining = final === null ? null : Math.round((final - paid) * 100) / 100;
  const m = (v: number | null) => money(v, currency);

  return (
    <aside
      aria-labelledby="booking-summary-title"
      className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm lg:sticky lg:top-24"
      data-summary-state={quote.state}
    >
      <h2
        id="booking-summary-title"
        className="flex items-center gap-2 bg-primary px-5 py-4 text-base font-bold text-primary-foreground"
      >
        <FileIcon className="size-5" />
        {t("title")}
      </h2>
      <div className="flex flex-col gap-4 px-5 py-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
            <BuildingIcon className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-foreground">
              {property ?? t("noProperty")}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {units.map((u) => u.title).join("، ") || "-"}
            </p>
          </div>
        </div>
        <dl className="flex flex-col">
          <Row label={t("checkIn")} value={when(draft.from)} />
          <Row label={t("checkOut")} value={when(draft.to)} />
        </dl>

        <div className="border-t border-border pt-4">
          <h3 className="mb-1 text-sm font-bold text-foreground">{t("guest")}</h3>
          <dl className="flex flex-col">
            <div
              className="flex items-center justify-between gap-3 py-1.5 text-sm"
              data-summary="guest"
            >
              <dt className="text-muted-foreground">{t("name")}</dt>
              <dd className="font-bold text-foreground">{draft.customer?.name ?? "-"}</dd>
            </div>
            <Row label={t("escorts")} value={String(draft.escorts + draft.escortsChild)} />
          </dl>
        </div>

        {/* The price shows once step 1 is complete (design 05 has no price yet). */}
        {quote.state === "idle" ? null : (
          <>
            <div className="border-t border-border pt-4">
              <h3 className="mb-1 text-sm font-bold text-foreground">{t("booking")}</h3>
              {quote.state === "loading" ? (
                <p className="py-2 text-sm text-muted-foreground" role="status">
                  {t("loading")}
                </p>
              ) : null}
              {quote.state === "error" ? (
                <p
                  className="py-2 text-sm font-medium text-destructive"
                  role="alert"
                  data-quote-error="true"
                >
                  {quote.message}
                </p>
              ) : null}
              {q ? (
                <dl className="flex flex-col">
                  {q.lines.map((line, i) => (
                    <div
                      key={`${line.kind}-${i}`}
                      className="flex items-center justify-between gap-3 py-1.5 text-sm"
                    >
                      <dt className="text-muted-foreground">
                        {line.kind === "service" ? line.title : kinds(line.kind)}{" "}
                        <span dir="ltr">
                          {line.price ?? "-"} × {line.count}
                        </span>
                        {line.kind === "service"
                          ? null
                          : ` ${t(line.kind === "hours" ? "per.hour" : "per.night", { count: line.count })}`}
                      </dt>
                      <dd className="font-bold text-foreground" dir="ltr">
                        {m(line.total)}
                      </dd>
                    </div>
                  ))}
                  <Row label={t("discount")} value={m(q.discount)} field="discount" />
                  <Row
                    label={q.taxRate ? t("taxRate", { rate: q.taxRate }) : t("tax")}
                    value={m(q.tax)}
                    field="tax"
                  />
                  {q.insurance ? (
                    <Row label={t("insurance")} value={m(q.insurance)} field="insurance" />
                  ) : null}
                  <div className="mt-2 border-t border-border pt-2">
                    <Row label={t("total")} value={m(q.final)} field="total" strong />
                  </div>
                </dl>
              ) : null}
            </div>

            <dl className="flex flex-col rounded-xl bg-muted/60 px-4 py-3">
              <Row label={t("final")} value={m(final)} field="final" />
              <Row label={t("paid")} value={m(paid)} field="paid" />
              <div
                className="flex items-center justify-between gap-3 py-1.5 text-sm"
                data-summary="remaining"
              >
                <dt className="text-muted-foreground">{t("remaining")}</dt>
                <dd className="font-bold text-destructive" dir="ltr">
                  {m(remaining)}
                </dd>
              </div>
            </dl>
          </>
        )}
      </div>
    </aside>
  );
}
