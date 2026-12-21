import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { riyadhDayOf, stayTime } from "@/lib/bookings/format";
import type { BookingFull, BookingFullResult } from "@/lib/bookings/types";
import { Amount } from "./amount";
import { CardIcon, HomeIcon, MapPinIcon, UserIcon } from "./booking-icons";
import { LocationBlock } from "./location-block";

/** Label and value of an info box line (value at the end, like the design). */
function InfoLine({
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
      <dt
        className={strong ? "shrink-0 font-bold text-foreground" : "shrink-0 text-muted-foreground"}
      >
        {label}
      </dt>
      <dd className={strong ? "text-end font-bold text-foreground" : "text-end text-foreground"}>
        {children}
      </dd>
    </div>
  );
}

/** A bordered box with an icon title (the four boxes of the expanded card). */
function InfoBox({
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

const METHOD_KEYS = ["Cash", "Bank", "Network", "DeferredPayment", "CreditCard", "Stc"];

/** The expanded card (design -3): tenant, unit, payment and location boxes. */
export function BookingExpanded({ booking: b }: { booking: BookingFull }) {
  const t = useTranslations("admin.bookings.expanded");
  const tb = useTranslations("admin.bookings");
  const methods = useTranslations("admin.bookings.methods");
  const hourly = b.rentType === "hour";
  const count = b.duration?.count ?? 0;
  const ids = (name: string) => `booking-${b.id}-${name}`;
  const methodNames = [
    ...new Set(b.payments.map((p) => (METHOD_KEYS.includes(p.name) ? methods(p.name) : p.name))),
  ];

  return (
    <div className="flex flex-col gap-4 px-4 pb-5 sm:px-5" data-expanded-body={b.id}>
      <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-lg font-bold text-foreground">{b.unit}</p>
          <p className="text-xs text-muted-foreground">
            {b.guest} · <span dir="ltr">{riyadhDayOf(b.createdAt) ?? "-"}</span>
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <p className="text-xs text-muted-foreground">{t("finalPrice")}</p>
          <Amount value={b.price.final} className="text-xl" />
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <InfoBox id={ids("guest")} title={t("guest")} icon={<UserIcon className="size-4" />}>
          <InfoLine label={t("rentType")}>
            {b.rentType ? tb(`rentTypes.${b.rentType}`) : "-"}
          </InfoLine>
          <InfoLine label={t("guestName")} field="guest-name">
            {b.guestInfo.name ?? "-"}
          </InfoLine>
          <InfoLine label={t("identity")} field="identity">
            {b.guestInfo.identity ?? t("missing")}
          </InfoLine>
          <InfoLine label={t("nationality")} field="nationality">
            {b.guestInfo.nationality ?? t("missing")}
          </InfoLine>
          <InfoLine label={t("address")}>{b.guestInfo.address ?? t("missing")}</InfoLine>
          <InfoLine label={t("phone")}>
            <span dir="ltr">{b.guestInfo.phone ?? "-"}</span>
          </InfoLine>
        </InfoBox>

        <InfoBox id={ids("unit")} title={t("unit")} icon={<HomeIcon className="size-4" />}>
          <InfoLine label={t("property")}>{b.property ?? "-"}</InfoLine>
          <InfoLine label={t("unitTitle")}>{b.unit}</InfoLine>
          <InfoLine label={t("duration")} field="duration">
            {count ? tb(hourly ? "duration.hours" : "duration.days", { count }) : "-"}
          </InfoLine>
          <InfoLine label={t("address")}>{b.address ?? "-"}</InfoLine>
          <InfoLine label={t("checkIn")} field="check-in">
            <span dir="ltr">{stayTime(b.checkIn, hourly)}</span>
          </InfoLine>
          <InfoLine label={t("checkOut")} field="check-out">
            <span dir="ltr">{stayTime(b.checkOut, hourly)}</span>
          </InfoLine>
        </InfoBox>

        <InfoBox id={ids("payment")} title={t("payment")} icon={<CardIcon className="size-4" />}>
          <InfoLine label={t("method")} field="method">
            {methodNames.length ? methodNames.join(" ، ") : "-"}
          </InfoLine>
          <InfoLine label={t("source")}>{b.source ? tb(`source.${b.source}`) : "-"}</InfoLine>
          <InfoLine label={t("total")}>
            <Amount value={b.price.total} className="font-medium" />
          </InfoLine>
          <InfoLine label={t("tax")}>
            <Amount value={b.price.tax} className="font-medium" />
          </InfoLine>
          <div className="my-1 border-t border-border" />
          <InfoLine label={t("finalPrice")} strong field="final">
            <Amount value={b.price.final} />
          </InfoLine>
          <InfoLine label={t("received")} strong field="received">
            <Amount value={b.price.received} />
          </InfoLine>
          <div className="my-1 border-t border-border" />
          <InfoLine label={t("remaining")} strong field="remaining">
            <Amount value={b.price.remaining} />
          </InfoLine>
        </InfoBox>

        <InfoBox
          id={ids("location")}
          title={t("location")}
          icon={<MapPinIcon className="size-4" />}
        >
          <InfoLine label={t("address")} field="address">
            {b.address ?? "-"}
          </InfoLine>
          <InfoLine label={t("building")}>{b.location.building ?? "-"}</InfoLine>
          <InfoLine label={t("zipCode")}>{b.location.zipCode ?? "-"}</InfoLine>
          {b.location.lat !== null && b.location.lng !== null ? (
            <div className="mt-2">
              <LocationBlock
                lat={b.location.lat}
                lng={b.location.lng}
                label={t("map", { place: b.property ?? b.unit })}
                enlarge={t("enlargeMap")}
              />
            </div>
          ) : null}
        </InfoBox>
      </div>
    </div>
  );
}

/** The expanded card's body for a result: details, or a short note. */
export function ExpandedBody({ result }: { result: BookingFullResult }) {
  const t = useTranslations("admin.bookings.expanded");
  if (result.state === "ok") return <BookingExpanded booking={result.booking} />;
  return (
    <p role="alert" className="px-5 pb-6 text-sm text-destructive" data-state={result.state}>
      {result.state === "not_found" ? t("notFound") : t("error")}
    </p>
  );
}

/** Placeholder of the expanded card while its details load. */
export function ExpandedSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-3 px-5 pb-5 lg:grid-cols-2">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-40 animate-pulse rounded-xl bg-muted" />
      ))}
    </div>
  );
}
