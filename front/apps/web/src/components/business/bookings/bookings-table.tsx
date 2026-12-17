import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { CalendarIcon, PlusIcon } from "@/components/business/icons";
import { Panel } from "@/components/business/panel";
import { Link } from "@/i18n/navigation";
import { bookingsHref, hasFilters, noFilters, pageWindow } from "@/lib/business/query";
import { newBookingHref } from "@/lib/business/routes";
import type { BookingFilters, BookingsList } from "@/lib/business/types";

const pageButton =
  "inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-3 text-sm font-medium";

export function Pagination({
  list,
  filters,
  hrefOf = bookingsHref,
}: {
  list: BookingsList;
  filters: BookingFilters;
  /** Href of the list with these filters (default: the business bookings page). */
  hrefOf?: (filters: BookingFilters) => string;
}) {
  const t = useTranslations("web.business.bookings.pagination");
  return (
    <PageNav
      page={list.page}
      lastPage={list.lastPage}
      href={(page) => hrefOf({ ...filters, page })}
      label={t("label")}
    />
  );
}

/** Previous / page numbers / next links of a server-rendered list. Nothing for one page. */
export function PageNav({
  page: current,
  lastPage,
  href: go,
  label,
}: {
  page: number;
  lastPage: number;
  href: (page: number) => string;
  label: string;
}) {
  const t = useTranslations("web.business.bookings.pagination");
  if (lastPage <= 1) return null;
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
      aria-label={label}
      className="flex flex-wrap items-center justify-center gap-2 border-t border-border px-5 py-4 sm:justify-between lg:px-6"
    >
      {edge(current - 1, t("previous"), current <= 1)}
      <ol className="flex flex-wrap items-center gap-1">
        {pageWindow(current, lastPage).map((page, i) =>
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
      {edge(current + 1, t("next"), current >= lastPage)}
    </nav>
  );
}

/** Nothing to list: a first-time note with "add booking", or a hint to change the search. */
export function BookingsEmpty({ filters }: { filters: BookingFilters }) {
  const t = useTranslations("web.business.bookings");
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
          href={bookingsHref(noFilters)}
          className="mt-2 inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-accent"
        >
          {t("filters.clear")}
        </Link>
      ) : (
        <Link
          href={newBookingHref}
          className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      )}
    </section>
  );
}

/** The backend failed: say so and offer the same URL again. */
export function BookingsError({ filters }: { filters: BookingFilters }) {
  const t = useTranslations("web.business.bookings.error");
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
  const t = useTranslations("web.business.bookings");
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
