import type { Locale } from "@withu/i18n";
import { cn } from "@withu/ui";
import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { SearchIcon } from "@/components/icons";
import { Link } from "@/i18n/navigation";
import { bookingsHref, hasFilters } from "@/lib/bookings/query";
import type { BookingFilters } from "@/lib/bookings/types";
import { BOOKING_STATUSES, type BookingStatus } from "@/lib/dashboard/types";

const field =
  "h-11 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const label = "text-xs font-medium text-muted-foreground";

/**
 * Status tabs (links) and a GET form for the search and the date range. Filters live in the
 * URL, so the page renders on the server and every state can be shared or reloaded.
 */
export function BookingsFilters({ filters }: { filters: BookingFilters }) {
  const t = useTranslations("admin.bookings");
  const ts = useTranslations("admin.dashboard.status");
  const locale = useLocale() as Locale;
  const tabs: (BookingStatus | null)[] = [null, ...BOOKING_STATUSES];

  return (
    <section aria-label={t("filters.label")} className="flex flex-col gap-4">
      <nav aria-label={t("filters.status")} className="-mx-1 overflow-x-auto px-1">
        {/* tab-bar: the new status pill grows in (packages/theme/interaction.css). */}
        <ul className="tab-bar tab-bar-pill flex w-max gap-2">
          {tabs.map((status) => {
            const active = filters.status === status;
            return (
              <li key={status ?? "all"}>
                <Link
                  href={bookingsHref({ ...filters, status, page: 1 })}
                  aria-current={active ? "page" : undefined}
                  data-status-tab={status ?? "all"}
                  className={cn(
                    "inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium whitespace-nowrap",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:bg-accent",
                  )}
                >
                  {status ? ts(status) : t("filters.all")}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <Form
        action={`/${locale}/bookings`}
        role="search"
        className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end"
      >
        {filters.status ? <input type="hidden" name="status" value={filters.status} /> : null}
        <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
          <label htmlFor="bookings-q" className={label}>
            {t("search.label")}
          </label>
          <div className="relative flex items-center">
            <SearchIcon className="pointer-events-none absolute start-3 size-4 text-muted-foreground" />
            <input
              id="bookings-q"
              type="search"
              name="q"
              defaultValue={filters.q}
              maxLength={100}
              placeholder={t("search.placeholder")}
              className={cn(field, "ps-9")}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="bookings-from" className={label}>
            {t("filters.from")}
          </label>
          <input
            id="bookings-from"
            type="date"
            name="from"
            defaultValue={filters.from ?? ""}
            className={field}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="bookings-to" className={label}>
            {t("filters.to")}
          </label>
          <input
            id="bookings-to"
            type="date"
            name="to"
            defaultValue={filters.to ?? ""}
            className={field}
          />
        </div>
        <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-1">
          <button
            type="submit"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:flex-none"
          >
            {t("filters.apply")}
          </button>
          {hasFilters(filters) ? (
            <Link
              href={bookingsHref({ q: "", status: null, from: null, to: null, page: 1 })}
              className="inline-flex h-11 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium whitespace-nowrap text-foreground hover:bg-accent"
            >
              {t("filters.clear")}
            </Link>
          ) : null}
        </div>
      </Form>
    </section>
  );
}
