import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { SearchIcon } from "@/components/icons";
import { routes } from "@/components/shell/nav";
import { SEARCH_MAX } from "@/lib/bookings/query";
import { BOOKING_SORTS, type BookingFilters } from "@/lib/bookings/types";
import { ChevronDownIcon } from "./booking-icons";
import { SubmitOnChange } from "./submit-on-change";

const control =
  "h-11 rounded-lg border border-border bg-card text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Search (booking number or tenant name) and order (design: the bar above the cards). A plain
 * GET form: the list is rendered on the server from the URL; the order sends it on change.
 */
export function BookingsToolbar({ filters }: { filters: BookingFilters }) {
  const t = useTranslations("admin.bookings.toolbar");
  const locale = useLocale();

  return (
    <Form
      role="search"
      action={`/${locale}${routes.bookings}`}
      aria-label={t("label")}
      className="flex flex-wrap items-center gap-3"
    >
      <label className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
        <span className="sr-only">{t("search")}</span>
        <SearchIcon className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground" />
        <input
          type="search"
          name="q"
          defaultValue={filters.q}
          maxLength={SEARCH_MAX}
          placeholder={t("search")}
          className={`${control} w-full ps-9 pe-3 placeholder:text-muted-foreground`}
        />
      </label>
      <label className="relative">
        <span className="sr-only">{t("sort")}</span>
        <select
          name="sort"
          defaultValue={filters.sort}
          className={`${control} appearance-none ps-4 pe-9 font-medium`}
          data-sort="true"
        >
          {BOOKING_SORTS.map((sort) => (
            <option key={sort} value={sort}>
              {t(`sorts.${sort}`)}
            </option>
          ))}
        </select>
        <ChevronDownIcon
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 end-3 my-auto size-4 text-foreground"
        />
        <SubmitOnChange selector="select[data-sort]" />
      </label>
      <button type="submit" className="sr-only">
        {t("apply")}
      </button>
    </Form>
  );
}
