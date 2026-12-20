import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { BuildingIcon, CalendarIcon } from "@/components/icons";
import { Link } from "@/i18n/navigation";
import { riyadhDayOf } from "@/lib/bookings/format";
import { bookingsHref, hasFilters, noFilters, pageWindow } from "@/lib/bookings/query";
import type { BookingFilters, BookingStatus, BookingsList } from "@/lib/bookings/types";
import { CalendarClockIcon, ChevronDownIcon, UserIcon } from "./booking-icons";
import { Amount } from "./amount";
import { RowMenu } from "./row-menu";

/** Colour of the status strip at the start of a card (semantic tokens only). */
const stripTone: Record<BookingStatus, string> = {
  accept: "bg-success text-success-foreground",
  pending: "bg-highlight text-highlight-foreground",
  payment_pending: "bg-info text-info-foreground",
  cancel: "bg-destructive text-destructive-foreground",
};

/** The coloured strip with the status, read from the bottom up (design). */
export function StatusStrip({ status }: { status: BookingStatus }) {
  const t = useTranslations("admin.bookings.status");
  return (
    <span
      data-status={status}
      className={cn(
        // Rounded itself: the card cannot clip its children (the ⋮ menu opens over the next card).
        "flex w-8 shrink-0 items-center justify-center rounded-s-xl py-3 text-xs font-bold sm:w-9",
        stripTone[status],
      )}
    >
      <span className="rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">{t(status)}</span>
    </span>
  );
}

/** "Not shown": a booking without a price (0 or none) shows this chip instead of the total. */
export function NotShown() {
  const t = useTranslations("admin.bookings");
  return (
    <span
      data-amount="none"
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-muted px-2 py-1 text-xs font-bold text-muted-foreground"
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {t("notShown")}
    </span>
  );
}

/** A small icon + text of the card's second line. */
function Meta({ icon, label, children }: { icon: ReactNode; label?: string; children: ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
      <span className="shrink-0 text-primary" title={label}>
        {icon}
      </span>
      {label ? <span className="sr-only">{label}</span> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

type Props = {
  list: BookingsList;
  filters: BookingFilters;
  /** Id of the expanded card (`?booking=`). */
  expanded: string | null;
  /** The expanded card's details (rendered by the page, inside a Suspense). */
  details: ReactNode;
};

/**
 * The bookings as cards (design): booking number, tenant, property type, booking day, total (or
 * "not shown"), the ⋮ menu, a button that expands the card, and the status strip. The expand
 * button is a link (`?booking=`), so the server renders the details.
 */
export function BookingsCards({ list, filters, expanded, details }: Props) {
  const t = useTranslations("admin.bookings");

  return (
    <section aria-labelledby="bookings-results" className="flex flex-col gap-3">
      <h2 id="bookings-results" className="sr-only">
        {t("results", {
          from: (list.page - 1) * list.perPage + 1,
          to: (list.page - 1) * list.perPage + list.rows.length,
          total: list.total,
        })}
      </h2>
      <ul className="flex flex-col gap-2">
        {list.rows.map((b) => {
          const open = expanded === b.id;
          return (
            <li key={b.id} data-booking={b.id} data-expanded={open ? "true" : undefined}>
              <article
                aria-labelledby={`booking-${b.id}`}
                className="flex rounded-xl border border-border bg-card text-card-foreground shadow-sm"
              >
                <StatusStrip status={b.status} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <h3 id={`booking-${b.id}`} className="text-base font-bold text-foreground">
                        <span dir="ltr">#{b.code}</span>
                      </h3>
                      <p className="flex flex-wrap items-center gap-x-6 gap-y-1">
                        <Meta icon={<UserIcon className="size-4" />}>
                          {t("card.guest")}{" "}
                          <span className="font-medium text-foreground" data-field="guest">
                            {b.guest}
                          </span>
                        </Meta>
                        <Meta icon={<BuildingIcon className="size-4" />} label={t("card.kind")}>
                          <span data-field="kind">{b.kind}</span>
                        </Meta>
                        <Meta icon={<CalendarClockIcon className="size-4" />} label={t("card.day")}>
                          <span dir="ltr">{riyadhDayOf(b.createdAt) ?? "-"}</span>
                        </Meta>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="me-4">
                        {b.amount === null ? (
                          <NotShown />
                        ) : (
                          <Amount value={b.amount} className="text-lg" data-amount="true" />
                        )}
                      </div>
                      <RowMenu id={b.id} code={b.code} status={b.status} />
                      <Link
                        href={bookingsHref(filters, { booking: open ? null : b.id })}
                        scroll={false}
                        aria-expanded={open}
                        aria-label={t(open ? "card.collapse" : "card.expand", { code: b.code })}
                        data-expand={b.id}
                        className="flex size-9 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <ChevronDownIcon className={cn("size-4", open && "rotate-180")} />
                      </Link>
                    </div>
                  </div>
                  {open ? details : null}
                </div>
              </article>
            </li>
          );
        })}
      </ul>
      <Pagination list={list} filters={filters} />
    </section>
  );
}

const pageButton =
  "inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-3 text-sm font-medium";

/** Previous / page numbers / next links of the server-rendered list. Nothing for one page. */
export function Pagination({ list, filters }: { list: BookingsList; filters: BookingFilters }) {
  const t = useTranslations("admin.bookings.pagination");
  const current = list.page;
  if (list.lastPage <= 1) return null;
  const go = (page: number) => bookingsHref({ ...filters, page });
  const edge = (page: number, text: string, disabled: boolean) =>
    disabled ? (
      <span
        aria-disabled="true"
        className={cn(pageButton, "border-border text-muted-foreground opacity-60")}
      >
        {text}
      </span>
    ) : (
      <Link
        href={go(page)}
        className={cn(pageButton, "border-border text-foreground hover:bg-accent")}
      >
        {text}
      </Link>
    );

  return (
    <nav
      aria-label={t("label")}
      className="flex flex-wrap items-center justify-center gap-2 pt-2 sm:justify-between"
    >
      {edge(current - 1, t("previous"), current <= 1)}
      <ol className="flex flex-wrap items-center gap-1">
        {pageWindow(current, list.lastPage).map((page, i) =>
          page === null ? (
            <li key={`gap-${i}`} aria-hidden="true" className="px-1 text-sm text-muted-foreground">
              …
            </li>
          ) : (
            <li key={page}>
              <Link
                href={go(page)}
                aria-label={t("page", { page })}
                aria-current={page === current ? "page" : undefined}
                className={cn(
                  pageButton,
                  page === current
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
      {edge(current + 1, t("next"), current >= list.lastPage)}
    </nav>
  );
}

/** Nothing to list: a first-time note, or a hint to change the search. */
export function BookingsEmpty({ filters }: { filters: BookingFilters }) {
  const t = useTranslations("admin.bookings.empty");
  const filtered = hasFilters(filters);
  return (
    <section
      data-state="empty"
      className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center"
    >
      <span className="flex size-12 items-center justify-center rounded-lg bg-accent text-primary">
        <CalendarIcon className="size-6" />
      </span>
      <p className="font-bold text-foreground">{filtered ? t("filteredTitle") : t("title")}</p>
      <p className="text-sm text-muted-foreground">{filtered ? t("filteredBody") : t("body")}</p>
      {filtered ? (
        <Link
          href={bookingsHref(noFilters)}
          className="mt-2 inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-accent"
        >
          {t("clear")}
        </Link>
      ) : null}
    </section>
  );
}

/** The backend failed: say so and offer the same URL again. */
export function BookingsError({ filters }: { filters: BookingFilters }) {
  const t = useTranslations("admin.bookings.error");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t("title")}</p>
      <p className="text-sm text-muted-foreground">{t("body")}</p>
      <Link
        href={bookingsHref(filters)}
        className="mt-2 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"
      >
        {t("retry")}
      </Link>
    </section>
  );
}

/** Placeholder cards while the list loads. */
export function BookingsSkeleton() {
  const t = useTranslations("admin.bookings");
  return <SkeletonCards label={t("loading")} />;
}

/**
 * The skeleton without messages, for loading.tsx: it renders before the page has set the
 * request locale, and a translation there would fix the whole request to the default locale.
 */
export function SkeletonCards({ label }: { label?: string }) {
  return (
    <div aria-busy="true" data-state="loading" className="flex flex-col gap-2">
      {label ? (
        <span className="sr-only" role="status">
          {label}
        </span>
      ) : null}
      {Array.from({ length: 5 }, (_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="flex h-[4.75rem] animate-pulse items-center gap-3 rounded-xl border border-border bg-card px-5"
        >
          <span className="flex flex-1 flex-col gap-2">
            <span className="h-3 w-28 rounded-sm bg-muted" />
            <span className="h-3 w-72 max-w-full rounded-sm bg-muted" />
          </span>
          <span className="h-6 w-20 rounded-md bg-muted" />
        </div>
      ))}
    </div>
  );
}
