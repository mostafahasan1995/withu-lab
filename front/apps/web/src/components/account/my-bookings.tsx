import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { CalendarIcon, SearchIcon } from "@/components/business/icons";
import { SubmitOnChange } from "@/components/business/bookings/submit-on-change";
import { Link } from "@/i18n/navigation";
import { myBookingsHref } from "@/lib/account/bookings";
import { accountRoutes } from "@/lib/account/routes";
import { hasFilters, noFilters, SEARCH_MAX } from "@/lib/business/query";
import { BOOKING_STATUSES, type BookingFilters } from "@/lib/business/types";

/**
 * Pieces of "حجوزاتي" (design user-dashboard bookings 00): the search and the status filter
 * ("كل الحالات"), and the empty / error states. Server components: the toolbar is a plain GET
 * form, so the list renders on the server from the URL.
 */

const control =
  "h-11 rounded-lg border border-border bg-card text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function MyBookingsToolbar({ filters }: { filters: BookingFilters }) {
  const t = useTranslations("web.userDashboard.bookings");
  const status = useTranslations("web.userDashboard.bookings.statusUser");
  const locale = useLocale();
  return (
    <Form
      role="search"
      action={`/${locale}${accountRoutes.bookings}`}
      className="flex flex-wrap items-center gap-3"
      aria-label={t("toolbar.label")}
    >
      <label className="relative min-w-0 flex-1 sm:max-w-[16rem]">
        <span className="sr-only">{t("toolbar.searchLabel")}</span>
        <SearchIcon className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground" />
        <input
          id="my-bookings-search"
          type="search"
          name="q"
          defaultValue={filters.search ?? ""}
          maxLength={SEARCH_MAX}
          placeholder={t("toolbar.search")}
          className={`${control} w-full ps-9 pe-3 placeholder:text-muted-foreground`}
        />
      </label>
      <label className="relative">
        <span className="sr-only">{t("toolbar.status")}</span>
        <select
          id="my-bookings-status"
          name="status"
          defaultValue={filters.status ?? ""}
          className={`${control} appearance-none ps-3 pe-9`}
          data-status-filter="true"
        >
          <option value="">{t("toolbar.allStatuses")}</option>
          {BOOKING_STATUSES.map((value) => (
            <option key={value} value={value}>
              {status(value)}
            </option>
          ))}
        </select>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 end-3 my-auto h-fit text-xs text-muted-foreground"
        >
          ▾
        </span>
        <SubmitOnChange selector="select[data-status-filter]" />
      </label>
      <button type="submit" className="sr-only">
        {t("toolbar.apply")}
      </button>
    </Form>
  );
}

/** No booking: a first-time note (book from the site), or a hint to change the search. */
export function MyBookingsEmpty({ filters }: { filters: BookingFilters }) {
  const t = useTranslations("web.userDashboard.bookings.empty");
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
      <Link
        href={filtered ? myBookingsHref(noFilters) : "/stays"}
        className="mt-2 inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-accent"
      >
        {filtered ? t("clear") : t("browse")}
      </Link>
    </section>
  );
}

/** The backend failed: say so and offer the same URL again. */
export function MyBookingsError({ filters }: { filters: BookingFilters }) {
  const t = useTranslations("web.userDashboard.bookings.error");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t("title")}</p>
      <p className="text-sm text-muted-foreground">{t("body")}</p>
      <Link
        href={myBookingsHref(filters)}
        className="mt-2 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"
      >
        {t("retry")}
      </Link>
    </section>
  );
}
