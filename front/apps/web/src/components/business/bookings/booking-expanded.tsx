import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { BuildingIcon, MapPinIcon } from "@/components/business/icons";
import { money, riyadhDayOf } from "@/lib/business/format";
import type { BookingFull, BookingFullResult } from "@/lib/business/types";
import { OwnerBookingBanner } from "./booking-banners";
import { CardIcon, UserIcon } from "./booking-icons";
import { LocationBlock } from "./location-block";

/**
 * Whose card it is: the owner's (business bookings: the refused / waiting-for-payment notes) or
 * the guest's ("حجوزاتي": the note that the rest is paid to the owner on arrival).
 */
export type ExpandedSide = "owner" | "guest";

/** Label and value of an info box line (value at the end, like the design). */
export function InfoLine({
  label,
  children,
  strong,
  field,
}: {
  label: string;
  children: ReactNode;
  strong?: boolean;
  field?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-sm" data-field={field}>
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className={strong ? "text-end font-bold text-foreground" : "text-end text-foreground"}>
        {children}
      </dd>
    </div>
  );
}

/** A bordered box with an icon title (the four boxes of design 01). */
export function InfoBox({
  title,
  icon,
  children,
  id,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  id: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-4"
    >
      <h4 id={id} className="flex items-center gap-2 text-sm font-bold text-foreground">
        <span className="text-primary">{icon}</span>
        {title}
      </h4>
      <dl className="flex flex-col">{children}</dl>
    </section>
  );
}

/** A day of the booking `YYYY-MM-DD` (the time too for hourly bookings). */
export function stayTime(value: string | null, hourly: boolean): string {
  if (!value) return "-";
  return hourly ? value.slice(0, 16) : value.slice(0, 10);
}

/** Method name -> its label key (`Cash`, `Bank`, … ; providers keep their name). */
export const METHOD_KEYS = ["Cash", "Bank", "Network", "DeferredPayment", "CreditCard", "Stc"];

export function usePaymentLabel() {
  const t = useTranslations("web.business.bookings.methods");
  return (name: string) => (METHOD_KEYS.includes(name) ? t(name) : name);
}

/**
 * The expanded card (design 01): guest, unit, payment and location boxes. The payment box is the
 * same for every booking (reception or WithU): the methods, the source, one line per payment
 * (with its bank), the total, the platform fee when there is one, the VAT, then final, received
 * and remaining.
 */
export function BookingExpanded({
  booking: b,
  side = "owner",
}: {
  booking: BookingFull;
  side?: ExpandedSide;
}) {
  const t = useTranslations("web.business.bookings.expanded");
  const tb = useTranslations("web.business.bookings");
  const currency = useTranslations("web.business")("currencyShort");
  const methodLabel = usePaymentLabel();
  const sep = useLocale() === "ar" ? "، " : ", ";
  const hourly = b.rentType === "hour";
  const count = b.duration?.count ?? 0;
  const location = [b.location.street, b.city].filter(Boolean).join(sep) || "-";
  const ids = (name: string) => `booking-${b.id}-${name}`;
  const remaining = b.price.remaining ?? 0;
  // One line per payment taken (a deferred line without an amount is only in the method list).
  const paid = b.payments.filter((p) => p.amount !== null);
  // The platform fee of a WithU booking (none at the reception).
  const fee = b.summary.commission;

  return (
    <div className="flex flex-col gap-4 px-4 py-4 sm:px-5" data-expanded-body={b.id}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-lg font-bold text-foreground">{b.unit}</p>
          <p className="text-xs text-muted-foreground">
            {b.guest} · <span dir="ltr">{riyadhDayOf(b.createdAt) ?? "-"}</span>
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <p className="text-xs text-muted-foreground">{t("finalPrice")}</p>
          <p className="text-xl font-extrabold text-foreground">{money(b.price.final, currency)}</p>
        </div>
      </div>

      {side === "owner" ? <OwnerBookingBanner booking={b} /> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <InfoBox id={ids("guest")} title={t("guest")} icon={<UserIcon className="size-4" />}>
          <InfoLine label={t("rentType")}>
            {b.rentType ? tb(`rentTypes.${b.rentType}`) : "-"}
          </InfoLine>
          <InfoLine label={t("guestName")} field="guest">
            {b.guestInfo.name ?? "-"}
          </InfoLine>
          <InfoLine label={t("identity")}>{b.guestInfo.identity ?? t("missing")}</InfoLine>
          <InfoLine label={t("nationality")}>{b.guestInfo.nationality ?? t("missing")}</InfoLine>
          <InfoLine label={t("address")}>{b.guestInfo.address ?? t("missing")}</InfoLine>
          <InfoLine label={t("phone")}>
            <span dir="ltr">{b.guestInfo.phone ?? "-"}</span>
          </InfoLine>
        </InfoBox>

        <InfoBox id={ids("unit")} title={t("unit")} icon={<BuildingIcon className="size-4" />}>
          <InfoLine label={t("property")}>{b.property ?? "-"}</InfoLine>
          <InfoLine label={t("unitTitle")}>{b.unit}</InfoLine>
          <InfoLine label={t("duration")}>
            {count ? tb(hourly ? "duration.hours" : "duration.nights", { count }) : "-"}
          </InfoLine>
          <InfoLine label={t("checkIn")}>
            <span dir="ltr">{stayTime(b.checkIn, hourly)}</span>
          </InfoLine>
          <InfoLine label={t("checkOut")}>
            <span dir="ltr">{stayTime(b.checkOut, hourly)}</span>
          </InfoLine>
        </InfoBox>

        <InfoBox id={ids("payment")} title={t("payment")} icon={<CardIcon className="size-4" />}>
          <InfoLine label={t("method")} field="method">
            {b.payments.length
              ? [...new Set(b.payments.map((p) => methodLabel(p.name)))].join(sep)
              : "-"}
          </InfoLine>
          <InfoLine label={t("source")} field="source">
            {b.source ? tb(`source.${b.source}`) : "-"}
          </InfoLine>
          {paid.map((p, i) => (
            <InfoLine
              key={`${p.name}-${i}`}
              label={p.bank ? `${methodLabel(p.name)} — ${p.bank}` : methodLabel(p.name)}
              field="payment-line"
            >
              {money(p.amount, currency)}
            </InfoLine>
          ))}
          <div className="my-1 border-t border-border" />
          <InfoLine label={t("total")} field="total">
            {money(b.price.total, currency)}
          </InfoLine>
          {fee !== null ? (
            <InfoLine label={t("platformFee")} field="platform-fee">
              {money(fee, currency)}
            </InfoLine>
          ) : null}
          <InfoLine label={t("tax")} field="tax">
            {money(b.price.tax, currency)}
          </InfoLine>
          <div className="my-1 border-t border-border" />
          <InfoLine label={t("finalPrice")} strong field="final">
            {money(b.price.final, currency)}
          </InfoLine>
          <InfoLine label={t("received")} strong field="received">
            {money(b.price.received, currency)}
          </InfoLine>
          <div className="my-1 border-t border-border" />
          <InfoLine label={t("remaining")} strong field="remaining">
            {money(b.price.remaining, currency)}
          </InfoLine>
          {side === "guest" && b.status === "accept" && remaining > 0 ? (
            <p className="pt-1 text-sm font-bold text-warning" data-remaining-note>
              {t("remainingNote")}
            </p>
          ) : null}
        </InfoBox>

        <InfoBox
          id={ids("location")}
          title={t("location")}
          icon={<MapPinIcon className="size-4" />}
        >
          <InfoLine label={t("address")}>{location}</InfoLine>
          <InfoLine label={t("building")}>{b.location.building ?? "-"}</InfoLine>
          <InfoLine label={t("zipCode")}>{b.location.zipCode ?? "-"}</InfoLine>
          {b.location.lat !== null && b.location.lng !== null ? (
            <div className="mt-2">
              <LocationBlock
                lat={b.location.lat}
                lng={b.location.lng}
                label={t("map", { place: b.property ?? b.unit })}
              />
            </div>
          ) : null}
        </InfoBox>
      </div>
    </div>
  );
}

/** The expanded card's body for a result: details, or a short note. */
export function ExpandedBody({
  result,
  side = "owner",
}: {
  result: BookingFullResult;
  side?: ExpandedSide;
}) {
  const t = useTranslations("web.business.bookings.expanded");
  if (result.state === "ok") return <BookingExpanded booking={result.booking} side={side} />;
  return (
    <p role="alert" className="px-5 py-6 text-sm text-destructive" data-state={result.state}>
      {result.state === "not_found" ? t("notFound") : t("error")}
    </p>
  );
}

/** Placeholder of the expanded card while its details load. */
export function ExpandedSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-4 px-5 py-4 lg:grid-cols-2">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-40 animate-pulse rounded-xl bg-muted" />
      ))}
    </div>
  );
}
