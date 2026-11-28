import type { Locale } from "@withu/i18n";
import { cn } from "@withu/ui";
import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { bookingsHref, hasFilters, noFilters } from "@/lib/business/query";
import { businessRoutes } from "@/lib/business/routes";
import { BOOKING_STATUSES, type BookingFilters, type BookingStatus } from "@/lib/business/types";

const field =
  "h-11 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const label = "text-xs font-medium text-muted-foreground";

/**
 * Status tabs (links) and a GET form for the date range. Filters live in the URL, so the page
 * renders on the server and every state can be shared or reloaded.
 */
export function BookingsFilters({ filters }: { filters: BookingFilters }) {
  const t = useTranslations("web.business.bookings");
  const ts = useTranslations("web.business.status");
  const locale = useLocale() as Locale;
  const tabs: (BookingStatus | null)[] = [null, ...BOOKING_STATUSES];

  return (
    <section aria-label={t("filters.label")} className="flex flex-col gap-4">
      <nav aria-label={t("filters.status")} className="-mx-1 overflow-x-auto px-1">
        <ul className="flex w-max gap-2">
          {tabs.map((status) => {
            const active = filters.status === status;
            return (
              <li key={status ?? "all"}>
                <Link
                  href={bookingsHref({ ...filters, status, page: 1 })}
                  aria-current={active ? "page" : undefined}
                  data-status-tab={status ?? "all"}
                  className={cn(
                    "inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium whitespace-nowrap transition-colors",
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
        action={`/${locale}${businessRoutes.bookings}`}
        className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end"
      >
        {filters.status ? <input type="hidden" name="status" value={filters.status} /> : null}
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
              href={bookingsHref(noFilters)}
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
