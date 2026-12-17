import { cn } from "@withu/ui";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ChevronEndIcon, StarIcon } from "@/components/site/icons";
import { routes } from "@/components/site/nav";
import { Link } from "@/i18n/navigation";
import { initialOf } from "@/lib/business/format";
import { formatAmount, formatClock, formatDayMonth, formatRating } from "@/lib/stays/format";
import {
  modesOf,
  RATING_KEYS,
  type StayCalendar,
  type StayDetails,
} from "@/lib/stays/stay-details";
import { BookingBox } from "./booking-box";
import { ContactHost, ReportStay } from "./stay-dialogs";
import { StayGallery } from "./stay-gallery";
import { RecordView } from "./record-view";
import { StayHeaderActions } from "./stay-header-actions";
import {
  BellIcon,
  ClockIcon,
  CountIcon,
  FeatureIcon,
  GuestIcon,
  KeyIcon,
  MedalIcon,
  PercentIcon,
  PinIcon,
  PulseIcon,
  RuleIcon,
  ShieldIcon,
  TagIcon,
  WalletIcon,
} from "./stay-icons";
import { StayLocation } from "./stay-location";
import { StayReviews } from "./stay-reviews";
import { Stars } from "./stars";

type Props = {
  stay: StayDetails;
  calendar: StayCalendar;
  /** An ordinary user is signed in. */
  signedIn: boolean;
  /** The user sign-in with `next` back to this page (guests); null when signed in. */
  loginHref: string | null;
  today: string;
  hourNow: number;
};

const tile =
  "flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary [&_svg]:size-5";

/** A section of the details column, divided from the previous one by a line. */
function Section({
  name,
  title,
  children,
  className,
}: {
  name: string;
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      data-section={name}
      aria-label={title}
      className={cn("border-t border-border py-8 first:border-t-0 first:pt-0", className)}
    >
      {title ? <h2 className="text-2xl font-bold">{title}</h2> : null}
      {children}
    </section>
  );
}

/** A row of chips (main items, facilities, exceptions): 4 per row on wide screens. */
function Chips({ items, icon, name }: { items: string[]; icon: ReactNode; name: string }) {
  return (
    <ul
      className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
      data-chips={name}
    >
      {items.map((item, i) => (
        <li
          key={`${item}-${i}`}
          className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-base [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-primary"
        >
          {icon}
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** A card with an icon, a small label and a value (times, price, offer, deposit). */
function InfoCard({
  icon,
  label,
  children,
  name,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
  name: string;
}) {
  return (
    <li
      data-info={name}
      className="flex items-center gap-3 rounded-2xl border border-border bg-card px-5 py-5 [&>svg]:size-6 [&>svg]:shrink-0 [&>svg]:text-primary"
    >
      {icon}
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className="mt-1 text-base font-bold">{children}</div>
      </div>
    </li>
  );
}

/** Rating bar (0-5) drawn in SVG: no inline style under the CSP. */
function Bar({ value }: { value: number }) {
  const width = Math.max(0, Math.min(5, value)) * 20;
  return (
    <svg
      viewBox="0 0 100 4"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="h-1.5 w-full rounded-full rtl:-scale-x-100"
    >
      <rect width="100" height="4" rx="2" className="fill-accent" />
      <rect width={width} height="4" rx="2" className="fill-primary" />
    </svg>
  );
}

/**
 * The public stay details page (designs "STAYS DETAILS" 1-3): header, gallery, the details column
 * (overview, description, main items, facilities, rules, times, price, services, rating, map,
 * reviews, host, terms) and the booking box. Sections without data are left out.
 */
export async function StayPage({ stay, calendar, signedIn, loginHref, today, hourNow }: Props) {
  const t = await getTranslations("web.stay");
  const locale = await getLocale();
  const place = [stay.city, stay.district].filter(Boolean).join(" · ");
  const kinds = [stay.category, stay.unitType, stay.hosting].filter(Boolean) as string[];
  const facilities = [
    ["features", stay.facilities.features, <FeatureIcon key="f" />],
    ["safety", stay.facilities.safety, <ShieldIcon key="s" />],
    ["exceptional", stay.facilities.exceptional, <MedalIcon key="e" />],
  ] as const;
  const hasFacilities = facilities.some(([, items]) => items.length);
  const required = stay.services.filter((s) => s.required);
  const optional = stay.services.filter((s) => !s.required);
  const mode = modesOf(stay)[0] ?? "day";
  const { terms } = stay;
  const hasTerms =
    terms.conditions ||
    terms.insurance !== null ||
    terms.cancellationPolicy ||
    terms.freeCancellationDays !== null;

  return (
    <article data-stay={stay.id} className="pt-6 pb-24 lg:pt-10 lg:pb-[7.5rem]">
      <nav aria-label={t("breadcrumb.label")}>
        <ol className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <li>
            <Link href={routes.home} className="hover:text-primary">
              {t("breadcrumb.home")}
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronEndIcon className="size-3.5" />
          </li>
          <li>
            <Link href={routes.stays} className="hover:text-primary">
              {t("breadcrumb.stays")}
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronEndIcon className="size-3.5" />
          </li>
          <li aria-current="page">{t("breadcrumb.current")}</li>
        </ol>
      </nav>

      <header className="mt-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-bold text-primary">{t("eyebrow")}</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-[2.5rem] sm:leading-tight" data-stay-title>
            {stay.title}
          </h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {place ? (
              <span className="flex items-center gap-1.5" data-stay-place>
                <PinIcon className="size-4" />
                {place}
              </span>
            ) : null}
            {kinds.length ? (
              <span className="flex flex-wrap items-center gap-2" data-stay-kinds>
                {kinds.map((kind, i) => (
                  <span key={`${kind}-${i}`} className="flex items-center gap-2">
                    {i > 0 ? (
                      <span aria-hidden="true" className="size-1 rounded-full bg-border-strong" />
                    ) : null}
                    {kind}
                  </span>
                ))}
              </span>
            ) : null}
          </p>
        </div>
        <StayHeaderActions unitId={stay.id} title={stay.title} saved={stay.favourite} />
        {signedIn ? <RecordView unitId={stay.id} /> : null}
      </header>

      <div className="mt-8">
        <StayGallery photos={stay.photos} video={stay.video} title={stay.title} />
      </div>

      <div className="mt-10 grid gap-8 lg:mt-16 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,35.8rem)] lg:gap-8">
        <div className="min-w-0">
          <Section name="overview">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                {stay.hosting ? <p className="text-sm text-primary">{stay.hosting}</p> : null}
                {stay.unitType ? <p className="mt-1 text-2xl font-bold">{stay.unitType}</p> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <span
                  data-badge="booking"
                  className={cn(
                    "rounded-full border px-4 py-2 text-xs font-bold",
                    stay.instant
                      ? "border-highlight/40 bg-highlight/10 text-highlight"
                      : "border-info/40 bg-info/10 text-info",
                  )}
                >
                  {stay.instant ? t("instant") : t("onRequest")}
                </span>
                {stay.capacity > 0 ? (
                  <span
                    data-badge="capacity"
                    className="rounded-full border border-primary/30 bg-accent px-4 py-2 text-xs font-bold text-primary"
                  >
                    {t("upTo", { count: stay.capacity })}
                  </span>
                ) : null}
              </div>
            </div>
            {stay.counts.length || stay.capacity > 0 ? (
              <ul
                aria-label={t("countsLabel")}
                className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4"
              >
                {stay.counts.map((count) => (
                  <li
                    key={count.name}
                    data-count-card={count.name}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-border bg-card p-4"
                  >
                    <div>
                      <p className="text-xl font-bold">{count.count}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{count.name}</p>
                    </div>
                    <span className={tile}>
                      <CountIcon name={count.name} />
                    </span>
                  </li>
                ))}
                {stay.capacity > 0 ? (
                  <li
                    data-count-card="guests"
                    className="flex items-start justify-between gap-3 rounded-2xl border border-border bg-card p-4"
                  >
                    <div>
                      <p className="text-xl font-bold">{stay.capacity}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{t("guestsCount")}</p>
                    </div>
                    <span className={tile}>
                      <GuestIcon />
                    </span>
                  </li>
                ) : null}
              </ul>
            ) : null}
          </Section>

          {stay.description ? (
            <Section name="description" title={t("sections.description")}>
              <p className="mt-4 text-base leading-8 whitespace-pre-line">{stay.description}</p>
            </Section>
          ) : null}

          {stay.mainItems.length ? (
            <Section name="main-items" title={t("sections.mainItems")}>
              <Chips items={stay.mainItems} icon={<PulseIcon />} name="main-items" />
            </Section>
          ) : null}

          {hasFacilities ? (
            <Section name="facilities" title={t("sections.facilities")}>
              {facilities.map(([key, items, icon]) =>
                items.length ? (
                  <div key={key} className="mt-6" data-facility-group={key}>
                    <h3 className="text-sm text-muted-foreground">{t(`facilities.${key}`)}</h3>
                    <Chips items={[...items]} icon={icon} name={key} />
                  </div>
                ) : null,
              )}
            </Section>
          ) : null}

          {stay.houseRules || stay.exceptions.length ? (
            <Section name="rules" title={t("sections.rules")}>
              {stay.houseRules ? (
                <div className="mt-6">
                  <h3 className="text-sm text-muted-foreground">{t("rules.text")}</h3>
                  <p className="mt-3 text-base leading-8 whitespace-pre-line" data-house-rules>
                    {stay.houseRules}
                  </p>
                </div>
              ) : null}
              {stay.exceptions.length ? (
                <div className="mt-6">
                  <h3 className="text-sm text-muted-foreground">{t("rules.exceptions")}</h3>
                  <Chips items={stay.exceptions} icon={<RuleIcon />} name="exceptions" />
                </div>
              ) : null}
            </Section>
          ) : null}

          {stay.checkIn || stay.checkOut || stay.entryMethod ? (
            <Section name="times" title={t("sections.times")}>
              <ul className="mt-6 grid gap-3 sm:grid-cols-3">
                {stay.checkIn ? (
                  <InfoCard name="check-in" icon={<ClockIcon />} label={t("times.checkIn")}>
                    {formatClock(stay.checkIn, locale)}
                  </InfoCard>
                ) : null}
                {stay.checkOut ? (
                  <InfoCard name="check-out" icon={<ClockIcon />} label={t("times.checkOut")}>
                    {formatClock(stay.checkOut, locale)}
                  </InfoCard>
                ) : null}
                {stay.entryMethod ? (
                  <InfoCard name="entry" icon={<KeyIcon />} label={t("times.entry")}>
                    {stay.entryMethod}
                  </InfoCard>
                ) : null}
              </ul>
            </Section>
          ) : null}

          <Section name="price" title={t("sections.price")}>
            <ul className="mt-6 grid gap-3 sm:grid-cols-3">
              <InfoCard name="price" icon={<PercentIcon />} label={t("price.label")}>
                <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  {stay.nightPrice !== null ? (
                    <span data-price="night">
                      <span dir="ltr">
                        <span className="text-xs">SAR</span> {formatAmount(stay.nightPrice)}
                      </span>{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        / {t("price.perNight")}
                      </span>
                    </span>
                  ) : null}
                  {stay.hourPrice !== null ? (
                    <span data-price="hour">
                      <span dir="ltr">
                        <span className="text-xs">SAR</span> {formatAmount(stay.hourPrice)}
                      </span>{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        / {t("price.perHour")}
                      </span>
                    </span>
                  ) : null}
                </span>
              </InfoCard>
              {stay.offer ? (
                <InfoCard name="offer" icon={<TagIcon />} label={t("price.offer")}>
                  {t(stay.offer.type === "percent" ? "price.offerPercent" : "price.offerFixed", {
                    value: formatAmount(stay.offer.value),
                    date: stay.offer.to ? formatDayMonth(stay.offer.to, locale) : "",
                  })}
                </InfoCard>
              ) : null}
              {stay.deal ? (
                <InfoCard name="deal" icon={<TagIcon />} label={t("price.deal")}>
                  {t("price.dealText", {
                    price: formatAmount(stay.deal.price),
                    date: stay.deal.until ? formatDayMonth(stay.deal.until, locale) : "",
                  })}
                </InfoCard>
              ) : null}
              {stay.deposit > 0 ? (
                <InfoCard name="deposit" icon={<WalletIcon />} label={t("price.deposit")}>
                  <span dir="ltr">{formatAmount(stay.deposit)}%</span>
                </InfoCard>
              ) : null}
            </ul>
          </Section>

          {stay.services.length ? (
            <Section name="services" title={t("sections.services")}>
              {(
                [
                  ["required", required],
                  ["optional", optional],
                ] as const
              ).map(([kind, list]) =>
                list.length ? (
                  <div key={kind} className="mt-6" data-services={kind}>
                    <h3 className="text-sm text-muted-foreground">{t(`services.${kind}`)}</h3>
                    <ul className="mt-3 flex flex-wrap gap-3">
                      {list.map((service) => (
                        <li
                          key={service.id}
                          data-service-card={service.id}
                          className="flex h-14 items-center gap-3 rounded-xl border border-border bg-card px-4 text-base"
                        >
                          <BellIcon className="size-6 text-primary" />
                          <span>{service.name}</span>
                          <span aria-hidden="true">·</span>
                          <span dir="ltr" className="font-bold">
                            <span className="text-xs">SAR</span> {formatAmount(service.price)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null,
              )}
            </Section>
          ) : null}

          {stay.rating ? (
            <Section name="rating" title={t("sections.rating")}>
              <div className="mt-6 flex items-center gap-4">
                <p className="text-6xl font-bold text-primary" data-rating-overall>
                  {formatRating(stay.rating.overall)}
                </p>
                <div>
                  <p className="text-sm font-bold">{t("rating.stay")}</p>
                  <Stars
                    rating={stay.rating.overall}
                    label={t("rating.outOf", { rating: formatRating(stay.rating.overall) })}
                    className="mt-2"
                  />
                </div>
              </div>
              <dl className="mt-6 grid gap-x-12 gap-y-4 md:grid-cols-2">
                {RATING_KEYS.map((key) => (
                  <div key={key} className="flex items-center gap-4" data-rating={key}>
                    <dt className="w-24 shrink-0 text-xs text-muted-foreground">
                      {t(`rating.${key}`)}
                    </dt>
                    <dd className="flex flex-1 items-center gap-4">
                      <Bar value={stay.rating!.scores[key]} />
                      <span className="text-xs font-bold" data-rating-value>
                        {formatRating(stay.rating!.scores[key])}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
            </Section>
          ) : null}

          {stay.location ? (
            <Section name="location" title={t("sections.location")}>
              <StayLocation
                latitude={stay.location.latitude}
                longitude={stay.location.longitude}
                place={[stay.city, stay.district].filter(Boolean).join(" - ")}
              />
            </Section>
          ) : null}

          <Section name="reviews">
            <StayReviews reviews={stay.reviews} titleId="stay-reviews" />
          </Section>

          <Section name="host" title={t("sections.host")}>
            <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-center">
              <div className="relative flex w-full flex-col items-center gap-3 rounded-3xl border border-border bg-accent/40 px-8 py-6 sm:w-[21.25rem]">
                <span
                  aria-hidden="true"
                  className="flex size-[4.75rem] items-center justify-center rounded-2xl bg-accent-strong text-2xl font-bold text-primary"
                >
                  {initialOf(stay.host.name)}
                </span>
                <p className="text-xl font-bold" data-host-name>
                  {stay.host.id ? (
                    // The whole card opens the host's public profile (back link: this stay).
                    <Link
                      href={`${routes.hosts}/${encodeURIComponent(stay.host.id)}?stay=${encodeURIComponent(stay.id)}`}
                      data-host-profile-link
                      className="after:absolute after:inset-0 after:rounded-3xl hover:text-primary focus-visible:outline-none"
                    >
                      {stay.host.name}
                    </Link>
                  ) : (
                    stay.host.name
                  )}
                </p>
                <span className="rounded-full border border-border bg-card px-4 py-1 text-xs font-bold text-primary">
                  {t("host.role")}
                </span>
              </div>
              <div className="flex flex-col items-start gap-3">
                <p className="text-lg font-bold">{t("host.details")}</p>
                {stay.host.responseRate !== null ? (
                  <p className="text-sm text-muted-foreground" data-response-line>
                    {[
                      t("host.responseRate", { rate: stay.host.responseRate }),
                      stay.host.responseTime
                        ? t(`host.responseTime.${stay.host.responseTime}`)
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                ) : null}
                <ContactHost
                  unitId={stay.id}
                  hostName={stay.host.name}
                  loginHref={loginHref}
                  mode={mode}
                />
              </div>
            </div>
          </Section>

          {hasTerms ? (
            <Section name="terms" title={t("sections.terms")}>
              <dl className="mt-6 flex flex-col gap-6">
                {terms.conditions ? (
                  <div data-terms="conditions">
                    <dt className="text-lg font-bold">{t("terms.conditions")}</dt>
                    <dd
                      className={richText}
                      // Clean HTML only: rebuilt from the contracts allow list (lib/business/rich-html.ts).
                      dangerouslySetInnerHTML={{ __html: terms.conditions }}
                    />
                  </div>
                ) : null}
                {terms.insurance !== null ? (
                  <div data-terms="insurance">
                    <dt className="text-lg font-bold">{t("terms.insurance")}</dt>
                    <dd className="mt-2 text-base">
                      {t("terms.insuranceText", { amount: formatAmount(terms.insurance) })}
                    </dd>
                  </div>
                ) : null}
                {terms.cancellationPolicy ? (
                  <div data-terms="policy">
                    <dt className="text-lg font-bold">{t("terms.policy")}</dt>
                    <dd
                      className={richText}
                      dangerouslySetInnerHTML={{ __html: terms.cancellationPolicy }}
                    />
                  </div>
                ) : null}
                {terms.freeCancellationDays !== null ? (
                  <div data-terms="free-cancellation">
                    <dt className="text-lg font-bold">{t("terms.freeCancellation")}</dt>
                    <dd className="mt-2 text-base">
                      {t("terms.freeCancellationText", { days: terms.freeCancellationDays })}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </Section>
          ) : null}
        </div>

        <aside>
          <div className="lg:sticky lg:top-28">
            <BookingBox
              stay={stay}
              calendar={calendar}
              signedIn={signedIn}
              today={today}
              hourNow={hourNow}
            />
            <ReportStay unitId={stay.id} hostId={stay.host.id} loginHref={loginHref} />
          </div>
        </aside>
      </div>

      {/* Phones: the price and "حجز" stay at the bottom of the screen; they lead to the box. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card px-4 py-3 shadow-lg lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          {stay.nightPrice !== null || stay.hourPrice !== null ? (
            <p className="flex items-baseline gap-1">
              <span className="text-xs font-bold">SAR</span>
              <span className="text-xl font-bold">
                {formatAmount((stay.nightPrice ?? stay.hourPrice)!)}
              </span>
              <span className="text-sm text-muted-foreground">
                / {stay.nightPrice !== null ? t("box.perNight") : t("box.perHour")}
              </span>
              {stay.rating ? (
                <span dir="ltr" className="ms-2 flex items-center gap-1 text-xs font-bold">
                  <StarIcon className="size-3 text-highlight" />
                  {formatRating(stay.rating.overall)}
                </span>
              ) : null}
            </p>
          ) : (
            <span />
          )}
          <a
            href="#booking"
            data-mobile-book
            className="flex h-11 items-center rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground"
          >
            {stay.instant ? t("box.book") : t("box.request")}
          </a>
        </div>
      </div>
    </article>
  );
}

const richText = cn(
  "mt-2 text-base leading-8 break-words",
  "[&_h1]:my-2 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:my-2 [&_h2]:text-base [&_h2]:font-bold [&_h3]:my-2 [&_h3]:font-bold [&_p]:my-1 [&_strong]:font-bold",
  "[&_ul]:my-1 [&_ul]:list-disc [&_ul]:ps-6 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:ps-6 [&_li]:my-1",
);
