import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { CloseIcon } from "@/components/business/icons";
import { StatusPill } from "@/components/business/panel";
import { Link } from "@/i18n/navigation";
import { formatDay, money, riyadhDayOf, timeOf } from "@/lib/business/format";
import type { BookingDetails, BookingResult } from "@/lib/business/types";
import { DurationText } from "./bookings-table";
import { DrawerKeys } from "./drawer-keys";

export const DRAWER_CLOSE_ID = "booking-drawer-close";

/**
 * Side panel over the page (at the end side: left in Arabic, right in English). Rendered on the
 * server when the URL has `?booking=` (or `?unit=` on a property page); the backdrop and the
 * close button are links without it. Title and close label default to the booking drawer's.
 */
export function DrawerFrame({
  closeHref,
  children,
  kind = "booking",
  title,
  closeLabel,
}: {
  closeHref: string;
  children: ReactNode;
  kind?: string;
  title?: string;
  closeLabel?: string;
}) {
  const t = useTranslations("web.business.bookings.drawer");
  return (
    <div className="fixed inset-0 z-50" data-drawer={kind}>
      <Link
        href={closeHref}
        scroll={false}
        tabIndex={-1}
        aria-hidden="true"
        className="absolute inset-0 bg-scrim/40"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-drawer-title"
        className="absolute inset-y-0 end-0 flex w-full max-w-md flex-col overflow-hidden bg-card text-card-foreground shadow-xl sm:w-[90%]"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="booking-drawer-title" className="text-lg font-bold text-foreground">
            {title ?? t("title")}
          </h2>
          <Link
            id={DRAWER_CLOSE_ID}
            href={closeHref}
            scroll={false}
            aria-label={closeLabel ?? t("close")}
            className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CloseIcon className="size-5" />
          </Link>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
      </aside>
      <DrawerKeys closeHref={closeHref} focusId={DRAWER_CLOSE_ID} />
    </div>
  );
}

/** A titled block of label/value rows in a drawer. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-bold text-foreground">{title}</h3>
      <dl className="flex flex-col divide-y divide-border rounded-lg border border-border">
        {children}
      </dl>
    </section>
  );
}

export function Item({
  label,
  children,
  ltr,
  strong,
}: {
  label: string;
  children: ReactNode;
  ltr?: boolean;
  strong?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd
        dir={ltr ? "ltr" : undefined}
        className={strong ? "text-end font-bold text-foreground" : "text-end text-foreground"}
      >
        {children ?? "-"}
      </dd>
    </div>
  );
}

const dayTime = (value: string | null) => {
  const time = timeOf(value);
  return time ? `${formatDay(value)} · ${time}` : formatDay(value);
};

/** Everything about one booking, view only. */
export function BookingDetailsView({ booking: b }: { booking: BookingDetails }) {
  const t = useTranslations("web.business.bookings");
  const f = useTranslations("web.business.bookings.drawer.fields");
  const currency = useTranslations("web.business")("currencyShort");
  const s = (key: "stay" | "guest" | "unit" | "payment") => t(`drawer.sections.${key}`);
  const comma = useLocale() === "ar" ? "، " : ", ";

  return (
    <div className="flex flex-col gap-6" data-booking-details={b.id}>
      <div className="flex items-center justify-between gap-3 rounded-lg bg-muted px-4 py-3">
        <span className="flex flex-col">
          <span className="text-base font-extrabold text-foreground" dir="ltr">
            {b.code}
          </span>
          <span className="text-xs text-muted-foreground">
            {f("createdAt")}: {formatDay(riyadhDayOf(b.createdAt))}
          </span>
        </span>
        <StatusPill status={b.status} />
      </div>

      <Section title={s("stay")}>
        <Item label={f("checkIn")}>{dayTime(b.checkIn)}</Item>
        <Item label={f("checkOut")}>{dayTime(b.checkOut)}</Item>
        <Item label={f("duration")}>
          <DurationText duration={b.duration} />
        </Item>
        <Item label={f("adults")}>{b.escorts}</Item>
        <Item label={f("children")}>{b.escortsChild}</Item>
        <Item label={f("source")}>{b.source ? t(`source.${b.source}`) : null}</Item>
      </Section>

      <Section title={s("guest")}>
        <Item label={f("name")}>{b.guest}</Item>
        <Item label={f("phone")} ltr>
          {b.phone}
        </Item>
        <Item label={f("email")} ltr>
          {b.guestEmail}
        </Item>
      </Section>

      <Section title={s("unit")}>
        <Item label={f("units")}>{b.units.length ? b.units.join(comma) : b.unit}</Item>
        <Item label={f("property")}>{b.property}</Item>
        <Item label={f("city")}>{b.city}</Item>
      </Section>

      <Section title={s("payment")}>
        <Item label={f("total")}>{money(b.price.total, currency)}</Item>
        <Item label={f("discount")}>{money(b.price.discount, currency)}</Item>
        <Item label={f("tax")}>{money(b.price.tax, currency)}</Item>
        <Item label={f("insurance")}>{money(b.price.insurance, currency)}</Item>
        <Item label={f("final")} strong>
          {money(b.price.final, currency)}
        </Item>
        <Item label={f("received")}>{money(b.price.received, currency)}</Item>
        <Item label={f("remaining")}>{money(b.price.remaining, currency)}</Item>
      </Section>
    </div>
  );
}

/** Drawer body for each result of `getBooking`. */
export function BookingDrawerBody({
  result,
  retryHref,
}: {
  result: BookingResult;
  retryHref: string;
}) {
  const t = useTranslations("web.business.bookings.drawer");
  if (result.state === "ok") return <BookingDetailsView booking={result.booking} />;
  return (
    <div
      role={result.state === "error" ? "alert" : undefined}
      data-state={result.state}
      className="flex flex-col items-center gap-3 py-16 text-center"
    >
      <p className="font-bold text-foreground">
        {result.state === "error" ? t("error") : t("notFound")}
      </p>
      {result.state === "error" ? (
        <Link
          href={retryHref}
          scroll={false}
          className="inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-accent"
        >
          {t("retry")}
        </Link>
      ) : null}
    </div>
  );
}

export function DrawerSkeleton() {
  const t = useTranslations("web.business.bookings.drawer");
  return (
    <div aria-busy="true" data-state="loading" className="flex flex-col gap-4">
      <span className="sr-only" role="status">
        {t("loading")}
      </span>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} aria-hidden="true" className="h-28 animate-pulse rounded-lg bg-muted" />
      ))}
    </div>
  );
}
