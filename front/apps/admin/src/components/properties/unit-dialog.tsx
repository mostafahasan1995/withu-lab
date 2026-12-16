"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useState, type ReactNode } from "react";
import { CloseIcon } from "@/components/icons";
import { DialogFrame } from "@/components/settings/dialog-frame";
import { FailureBox } from "@/components/settings/form-bits";
import { Link } from "@/i18n/navigation";
import { decideUnitAction, type DecisionState } from "@/lib/properties/actions";
import { REASON_MAX, type DetailsResult, type UnitDetails } from "@/lib/properties/units";
import { UnitThumb } from "./pending-table";

const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

function Item({ label, children, ltr }: { label: string; children: ReactNode; ltr?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd dir={ltr ? "ltr" : undefined} className="min-w-0 text-end text-foreground">
        {children ?? "-"}
      </dd>
    </div>
  );
}

function Details({ unit }: { unit: UnitDetails }) {
  const t = useTranslations("admin.properties.dialog");
  const currency = useTranslations("admin.dashboard")("currencyShort");
  return (
    <div className="flex flex-col gap-5" data-unit-details={unit.id}>
      <div className="flex items-center gap-3 rounded-lg bg-muted px-4 py-3">
        <UnitThumb unit={unit} size="lg" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-base font-extrabold text-foreground">{unit.title}</span>
          <span className="truncate text-xs text-muted-foreground">
            {[unit.property, unit.city].filter(Boolean).join(" · ") || "-"}
          </span>
        </span>
      </div>

      <dl className="flex flex-col divide-y divide-border rounded-lg border border-border">
        <Item label={t("fields.code")} ltr>
          {unit.code ? `#${unit.code}` : null}
        </Item>
        <Item label={t("fields.owner")}>{unit.owner}</Item>
        <Item label={t("fields.phone")} ltr>
          {unit.ownerPhone}
        </Item>
        <Item label={t("fields.address")}>{unit.address}</Item>
        <Item label={t("fields.category")}>{unit.category}</Item>
        <Item label={t("fields.unitType")}>{unit.unitType}</Item>
        <Item label={t("fields.price")}>
          {unit.price
            ? `${amount.format(unit.price.amount)} ${currency} ${t(`per.${unit.price.per}`)}`
            : null}
        </Item>
        <Item label={t("fields.deposit")}>
          {unit.deposit !== null ? `${amount.format(unit.deposit)}%` : null}
        </Item>
        <Item label={t("fields.guests")}>{unit.guests}</Item>
        <Item label={t("fields.times")} ltr>
          {unit.checkIn || unit.checkOut
            ? `${unit.checkIn ?? "-"} / ${unit.checkOut ?? "-"}`
            : null}
        </Item>
        <Item label={t("fields.reservationType")}>
          {unit.reservationType ? t(`reservationTypes.${unit.reservationType}`) : null}
        </Item>
      </dl>

      {unit.description ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-bold text-foreground">{t("fields.description")}</h3>
          <p className="whitespace-pre-line text-sm leading-7 text-muted-foreground">
            {unit.description}
          </p>
        </section>
      ) : null}

      <section className="flex flex-col gap-2" aria-labelledby="unit-photos-title">
        <h3 id="unit-photos-title" className="text-sm font-bold text-foreground">
          {t("photos", { count: unit.photos.length })}
        </h3>
        {unit.photos.length ? (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" data-photos={unit.photos.length}>
            {unit.photos.map((src) => (
              <li key={src}>
                {/* eslint-disable-next-line @next/next/no-img-element -- same-origin /media URL */}
                <img
                  src={src}
                  alt=""
                  className="aspect-square w-full rounded-md bg-muted object-cover"
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t("noPhotos")}</p>
        )}
      </section>
    </div>
  );
}

/** "قبول" and "رفض" (with an optional note to the owner) of a waiting unit. */
function Decision({
  unit,
  page,
  closeHref,
}: {
  unit: UnitDetails;
  page: number;
  closeHref: string;
}) {
  const t = useTranslations("admin.properties.dialog");
  const locale = useLocale();
  const [state, action, pending] = useActionState<DecisionState, FormData>(decideUnitAction, {});
  const [refusing, setRefusing] = useState(false);
  const [decision, setDecision] = useState<"accepted" | "refused" | null>(null);
  const button =
    "inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
  return (
    <form
      action={action}
      onSubmit={(e) => {
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        setDecision(submitter?.value === "refused" ? "refused" : "accepted");
      }}
      className="flex flex-col gap-3 border-t border-border px-5 py-4"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={unit.id} />
      <input type="hidden" name="page" value={String(page)} />
      <FailureBox error={state.error} message={state.message} seq={state.seq} />
      {refusing ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="unit-reason" className="text-sm font-bold text-foreground">
            {t("reason")}
          </label>
          <textarea
            id="unit-reason"
            name="reason"
            rows={3}
            maxLength={REASON_MAX}
            placeholder={t("reasonPlaceholder")}
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        {refusing ? (
          <>
            <button
              type="submit"
              name="decision"
              value="refused"
              disabled={pending}
              aria-busy={pending || undefined}
              data-action="confirm-refuse"
              className={cn(
                button,
                "bg-destructive text-destructive-foreground hover:bg-destructive/90",
              )}
            >
              {pending && decision === "refused" ? t("refusing") : t("confirmRefuse")}
            </button>
            <button
              type="button"
              onClick={() => setRefusing(false)}
              disabled={pending}
              className={cn(button, "border border-border bg-card text-foreground hover:bg-accent")}
            >
              {t("back")}
            </button>
          </>
        ) : (
          <>
            <button
              type="submit"
              name="decision"
              value="accepted"
              disabled={pending}
              aria-busy={pending || undefined}
              data-action="accept"
              className={cn(button, "bg-primary text-primary-foreground hover:bg-primary/90")}
            >
              {pending && decision === "accepted" ? t("accepting") : t("accept")}
            </button>
            <button
              type="button"
              onClick={() => setRefusing(true)}
              disabled={pending}
              data-action="refuse"
              className={cn(
                button,
                "border border-destructive/40 bg-card text-destructive hover:bg-destructive/5",
              )}
            >
              {t("refuse")}
            </button>
          </>
        )}
        <Link
          href={closeHref}
          scroll={false}
          className={cn(
            button,
            "ms-auto border border-border bg-card text-foreground hover:bg-accent",
          )}
        >
          {t("cancel")}
        </Link>
      </div>
      <p className="text-xs text-muted-foreground">{t("decisionNote")}</p>
    </form>
  );
}

/**
 * The details of a waiting unit (read only) with "قبول" / "رفض", opened by `?unit=<id>` so it
 * renders on the server and survives a reload. Escape or the backdrop closes it.
 */
export function UnitDialog({
  result,
  closeHref,
  page,
}: {
  result: DetailsResult;
  closeHref: string;
  page: number;
}) {
  const t = useTranslations("admin.properties.dialog");
  return (
    <DialogFrame closeHref={closeHref} labelledBy="unit-dialog-title" size="form" name="unit">
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 id="unit-dialog-title" className="text-lg font-bold text-foreground">
          {t("title")}
        </h2>
        <Link
          href={closeHref}
          scroll={false}
          aria-label={t("close")}
          data-action="close"
          className="flex size-8 items-center justify-center rounded-md border border-border text-foreground hover:bg-accent"
        >
          <CloseIcon className="size-4" />
        </Link>
      </header>
      {result.state === "ok" ? (
        <>
          <div className="px-5 py-5">
            <Details unit={result.unit} />
          </div>
          <Decision unit={result.unit} page={page} closeHref={closeHref} />
        </>
      ) : (
        <p
          role="alert"
          data-state={result.state}
          className="px-5 py-10 text-center text-sm text-muted-foreground"
        >
          {t(result.state === "not_found" ? "notFound" : "error")}
        </p>
      )}
    </DialogFrame>
  );
}
