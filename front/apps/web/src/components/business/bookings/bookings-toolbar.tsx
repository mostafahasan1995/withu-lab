import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { PlusIcon, SearchIcon } from "@/components/business/icons";
import { Link } from "@/i18n/navigation";
import { bookingsHref, noFilters, SEARCH_MAX } from "@/lib/business/query";
import { businessRoutes, newBookingHref } from "@/lib/business/routes";
import { BOOKING_SORTS, type BookingFilters } from "@/lib/business/types";
import { XIcon } from "./booking-icons";
import { SubmitOnChange } from "./submit-on-change";

const control =
  "h-11 rounded-lg border border-border bg-card text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Search (booking number or guest name), order and "add booking" (design 00). A plain GET form:
 * the list is rendered on the server from the URL. The status and date filters of the overview's
 * links are kept as hidden fields and shown as a chip that clears them.
 */
export function BookingsToolbar({ filters }: { filters: BookingFilters }) {
  const t = useTranslations("web.business.bookings");
  const status = useTranslations("web.business.bookings.status");
  const locale = useLocale();
  const narrowed = Boolean(filters.status || filters.from || filters.to);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Form
          role="search"
          action={`/${locale}${businessRoutes.bookings}`}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-3"
          aria-label={t("toolbar.label")}
        >
          <label className="relative min-w-0 flex-1 sm:max-w-sm">
            <span className="sr-only">{t("toolbar.search")}</span>
            <SearchIcon className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground" />
            <input
              type="search"
              name="q"
              defaultValue={filters.search ?? ""}
              maxLength={SEARCH_MAX}
              placeholder={t("toolbar.search")}
              className={`${control} w-full ps-9 pe-3 placeholder:text-muted-foreground`}
            />
          </label>
          <label className="relative">
            <span className="sr-only">{t("toolbar.sort")}</span>
            <select
              name="sort"
              defaultValue={filters.sort ?? "latest"}
              className={`${control} appearance-none ps-3 pe-9`}
              data-sort="true"
            >
              {BOOKING_SORTS.map((sort) => (
                <option key={sort} value={sort}>
                  {t(`toolbar.sorts.${sort}`)}
                </option>
              ))}
            </select>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 end-3 my-auto h-fit text-xs text-muted-foreground"
            >
              ▾
            </span>
            <SubmitOnChange selector="select[data-sort]" />
          </label>
          {filters.status ? <input type="hidden" name="status" value={filters.status} /> : null}
          {filters.from ? <input type="hidden" name="from" value={filters.from} /> : null}
          {filters.to ? <input type="hidden" name="to" value={filters.to} /> : null}
          <button type="submit" className="sr-only">
            {t("toolbar.apply")}
          </button>
        </Form>
        <Link
          href={newBookingHref}
          data-add-booking="true"
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground shadow-sm hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      </div>
      {narrowed ? (
        <div className="flex">
          <Link
            href={bookingsHref({
              ...noFilters,
              search: filters.search ?? null,
              sort: filters.sort ?? "latest",
            })}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-accent px-3 py-1 text-xs font-medium text-accent-foreground hover:bg-accent/70"
            data-filter-chip="true"
          >
            {[
              filters.status ? status(filters.status) : null,
              filters.from ? t("toolbar.fromDay", { day: filters.from }) : null,
              filters.to ? t("toolbar.toDay", { day: filters.to }) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
            <XIcon className="size-3.5" aria-label={t("toolbar.clear")} />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
