import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { Panel } from "@/components/dashboard/panel";
import { StatusPill } from "@/components/dashboard/latest-bookings";
import { ArrowEndIcon, CalendarIcon } from "@/components/icons";
import { Link } from "@/i18n/navigation";
import { money, timeOf } from "@/lib/bookings/format";
import { bookingsHref, hasFilters, pageWindow, SEARCH_WINDOW } from "@/lib/bookings/query";
import type { BookingFilters, BookingRow, BookingsList, Duration } from "@/lib/bookings/types";
import { formatDay, initialOf } from "@/lib/dashboard/format";

export function DurationText({ duration }: { duration: Duration | null }) {
  const t = useTranslations("admin.bookings.duration");
  return duration ? <>{t(duration.unit, { count: duration.count })}</> : <>-</>;
}

function DayTime({ value }: { value: string | null }) {
  const time = timeOf(value);
  return (
    <span className="flex flex-col">
      <span>{formatDay(value)}</span>
      {time ? <span className="text-[0.6875rem] text-muted-foreground">{time}</span> : null}
    </span>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-sm font-bold text-primary">
      {initialOf(name)}
    </span>
  );
}

type Props = { list: BookingsList; filters: BookingFilters; selected: string | null };

/**
 * The bookings table from md up (scrolls sideways if needed), a list on phones. A row opens the
 * details drawer through `?booking=` so the server renders it.
 */
export function BookingsTable({ list, filters, selected }: Props) {
  const t = useTranslations("admin.bookings");
  const td = useTranslations("admin.dashboard");
  const head = "whitespace-nowrap px-3 py-3 text-start text-xs font-medium text-muted-foreground";
  const cell = "whitespace-nowrap px-3 py-3 text-xs text-muted-foreground";
  const open = (b: BookingRow) => bookingsHref(filters, { booking: b.id });
  const first = (list.page - 1) * list.perPage + 1;

  return (
    <Panel
      aria-labelledby="bookings-results"
      className="flex flex-col gap-0 px-0 py-0 lg:px-0 lg:py-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 lg:px-6">
        <h2 id="bookings-results" className="text-sm font-bold text-foreground">
          {t("results", { from: first, to: first + list.rows.length - 1, total: list.total })}
        </h2>
        {list.searchLimited ? (
          <p className="text-xs text-muted-foreground">
            {t("searchLimited", { count: SEARCH_WINDOW })}
          </p>
        ) : null}
      </div>

      {/* Phones: one block per booking instead of the wide table. */}
      <ul className="flex flex-col border-t border-border md:hidden">
        {list.rows.map((b) => (
          <li
            key={b.id}
            data-booking={b.id}
            className={cn(
              "border-b border-border last:border-b-0",
              selected === b.id && "bg-accent",
            )}
          >
            <Link
              href={open(b)}
              scroll={false}
              aria-label={t("view", { code: b.code })}
              className="flex items-center gap-3 px-5 py-4"
            >
              <Avatar name={b.guest} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate text-sm font-bold text-foreground">{b.guest}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {b.unit} · {formatDay(b.checkIn)}
                </span>
                <span className="text-[0.6875rem] text-muted-foreground" dir="ltr">
                  {b.code}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-sm font-bold text-foreground">
                  {money(b.amount, td("currencyShort"))}
                </span>
                <StatusPill status={b.status} />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[53.75rem] border-collapse">
          <thead className="border-y border-border">
            <tr>
              <th scope="col" className={cn(head, "ps-5 lg:ps-6")}>
                {t("columns.booking")}
              </th>
              <th scope="col" className={head}>
                {t("columns.unit")}
              </th>
              <th scope="col" className={head}>
                {t("columns.checkIn")}
              </th>
              <th scope="col" className={head}>
                {t("columns.checkOut")}
              </th>
              <th scope="col" className={head}>
                {t("columns.duration")}
              </th>
              <th scope="col" className={head}>
                {t("columns.amount")}
              </th>
              <th scope="col" className={head}>
                {t("columns.status")}
              </th>
              <th scope="col" className={cn(head, "pe-5 lg:pe-6")}>
                <span className="sr-only">{t("columns.details")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.rows.map((b) => (
              <tr
                key={b.id}
                data-booking={b.id}
                data-selected={selected === b.id ? "true" : undefined}
                className={cn(
                  "relative border-b border-border transition-colors last:border-b-0 hover:bg-muted",
                  selected === b.id && "bg-accent hover:bg-accent",
                )}
              >
                <td className={cn(cell, "ps-5 lg:ps-6")}>
                  <div className="flex items-center gap-3">
                    <Avatar name={b.guest} />
                    <span className="flex min-w-0 flex-col">
                      {/* The link covers the whole row (after:inset-0), so a click anywhere opens it. */}
                      <Link
                        href={open(b)}
                        scroll={false}
                        className="truncate text-sm font-bold text-foreground after:absolute after:inset-0 focus-visible:outline-none"
                      >
                        {b.guest}
                      </Link>
                      <span className="text-[0.6875rem] text-muted-foreground" dir="ltr">
                        {b.code}
                      </span>
                    </span>
                  </div>
                </td>
                <td className={cell}>
                  <span className="flex flex-col">
                    <span className="text-foreground">{b.unit}</span>
                    {b.property && b.property !== b.unit ? (
                      <span className="text-[0.6875rem]">{b.property}</span>
                    ) : null}
                  </span>
                </td>
                <td className={cell}>
                  <DayTime value={b.checkIn} />
                </td>
                <td className={cell}>
                  <DayTime value={b.checkOut} />
                </td>
                <td className={cell}>
                  <DurationText duration={b.duration} />
                </td>
                <td className={cn(cell, "font-bold text-foreground")}>
                  {money(b.amount, td("currencyShort"))}
                </td>
                <td className={cell}>
                  <StatusPill status={b.status} />
                </td>
                <td className={cn(cell, "pe-5 text-end lg:pe-6")}>
                  <Link
                    href={open(b)}
                    scroll={false}
                    aria-label={t("view", { code: b.code })}
                    className="relative z-10 inline-flex size-9 items-center justify-center rounded-md border border-border bg-card text-foreground hover:bg-accent"
                  >
                    <ArrowEndIcon className="size-4 rtl:rotate-180" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Pagination list={list} filters={filters} />
    </Panel>
  );
}

const pageButton =
  "inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-3 text-sm font-medium";

export function Pagination({ list, filters }: { list: BookingsList; filters: BookingFilters }) {
  const t = useTranslations("admin.bookings.pagination");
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
      className="flex flex-wrap items-center justify-center gap-2 border-t border-border px-5 py-4 sm:justify-between lg:px-6"
    >
      {edge(list.page - 1, t("previous"), list.page <= 1)}
      <ol className="flex flex-wrap items-center gap-1">
        {pageWindow(list.page, list.lastPage).map((page, i) =>
          page === null ? (
            <li key={`gap-${i}`} aria-hidden="true" className="px-1 text-sm text-muted-foreground">
              …
            </li>
          ) : (
            <li key={page}>
              <Link
                href={go(page)}
                aria-label={t("page", { page })}
                aria-current={page === list.page ? "page" : undefined}
                className={cn(
                  pageButton,
                  page === list.page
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
      {edge(list.page + 1, t("next"), list.page >= list.lastPage)}
    </nav>
  );
}

/** Nothing to list: a first-time note, or a hint to change the filters. */
export function BookingsEmpty({ filters }: { filters: BookingFilters }) {
  const t = useTranslations("admin.bookings");
  const filtered = hasFilters(filters);
  return (
    <section
      data-state="empty"
      className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center"
    >
      <span className="flex size-12 items-center justify-center rounded-lg bg-accent text-primary">
        <CalendarIcon className="size-6" />
      </span>
      <p className="font-bold text-foreground">
        {filtered ? t("empty.filteredTitle") : t("empty.title")}
      </p>
      <p className="text-sm text-muted-foreground">
        {filtered ? t("empty.filteredBody") : t("empty.body")}
      </p>
      {filtered ? (
        <Link
          href={bookingsHref({ q: "", status: null, from: null, to: null, page: 1 })}
          className="mt-2 inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-accent"
        >
          {t("filters.clear")}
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

/** Placeholder rows while the list loads. */
export function BookingsSkeleton() {
  const t = useTranslations("admin.bookings");
  return <SkeletonRows label={t("loading")} />;
}

/**
 * The skeleton without messages, for loading.tsx: it renders before the page has set the
 * request locale, and a translation there would fix the whole request to the default locale.
 */
export function SkeletonRows({ label }: { label?: string }) {
  return (
    <Panel aria-busy="true" data-state="loading" className="flex flex-col gap-3">
      {label ? (
        <span className="sr-only" role="status">
          {label}
        </span>
      ) : null}
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} aria-hidden="true" className="flex animate-pulse items-center gap-3 py-2">
          <span className="size-9 shrink-0 rounded-md bg-muted" />
          <span className="flex flex-1 flex-col gap-2">
            <span className="h-3 w-1/3 rounded-sm bg-muted" />
            <span className="h-3 w-1/2 rounded-sm bg-muted" />
          </span>
          <span className="h-6 w-20 rounded-md bg-muted" />
        </div>
      ))}
    </Panel>
  );
}
