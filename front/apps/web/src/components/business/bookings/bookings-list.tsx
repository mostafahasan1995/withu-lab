import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { BuildingIcon, CalendarIcon } from "@/components/business/icons";
import { Link } from "@/i18n/navigation";
import { money, riyadhDayOf } from "@/lib/business/format";
import { bookingsHref } from "@/lib/business/query";
import type { BookingFilters, BookingRow, BookingStatus, BookingsList } from "@/lib/business/types";
import { ChevronDownIcon, UserIcon } from "./booking-icons";
import { Pagination } from "./bookings-table";
import { RowMenu } from "./row-menu";

/** Colour of the status strip at the start of a card (semantic tokens only). */
const stripTone: Record<BookingStatus, string> = {
  accept: "bg-success text-success-foreground",
  pending: "bg-highlight text-highlight-foreground",
  payment_pending: "bg-primary text-primary-foreground",
  cancel: "bg-destructive text-destructive-foreground",
};

export function StatusStrip({ status, label }: { status: BookingStatus; label?: string }) {
  const t = useTranslations("web.business.bookings.status");
  return (
    <span
      data-status={status}
      className={cn(
        "flex w-8 shrink-0 items-center justify-center rounded-e-none py-3 text-xs font-bold sm:w-9",
        stripTone[status],
      )}
    >
      {/* Read from the bottom up, like the design. */}
      <span className="rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">
        {label ?? t(status)}
      </span>
    </span>
  );
}

/** A small icon + text of the card's second line. */
function Meta({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
      <span className="shrink-0 text-primary">{icon}</span>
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
  /** Href of the list with filters and an expanded card (default: the business bookings page). */
  hrefOf?: (filters: BookingFilters, extra?: { booking?: string | null }) => string;
  /** The ⋮ menu of a card (default: the business one: details, cancel, delete). */
  menu?: (booking: BookingRow) => ReactNode;
  /** Status names of the strip (default: the business ones; the guest's list has its own). */
  statusLabel?: (status: BookingStatus) => string;
  /** Buttons before the amount (the owner's "قبول" / "رفض" of an open request). */
  lead?: (booking: BookingRow, open: boolean) => ReactNode;
  /** A note under the card's first line (the guest's countdown to pay). */
  notice?: (booking: BookingRow) => ReactNode;
};

/** No price to show yet: none from the backend, or zero. */
const hasPrice = (amount: number | null): amount is number => amount !== null && amount > 0;

/**
 * The bookings as cards (design 00): booking number, guest, unit, booking day, amount, a status
 * strip, the row menu (details / cancel / delete) and a button that expands the card (01). The
 * expand button is a link (`?booking=`), so the server renders the details.
 */
export function BookingsCards({
  list,
  filters,
  expanded,
  details,
  hrefOf = bookingsHref,
  menu,
  statusLabel,
  lead,
  notice,
}: Props) {
  const t = useTranslations("web.business.bookings");
  const currency = useTranslations("web.business")("currencyShort");

  return (
    <section aria-labelledby="bookings-results" className="flex flex-col gap-3">
      <h2 id="bookings-results" className="sr-only">
        {t("results", {
          from: (list.page - 1) * list.perPage + 1,
          to: (list.page - 1) * list.perPage + list.rows.length,
          total: list.total,
        })}
      </h2>
      <ul className="flex flex-col gap-3">
        {list.rows.map((b) => {
          const open = expanded === b.id;
          const note = notice?.(b);
          return (
            <li key={b.id} data-booking={b.id} data-expanded={open ? "true" : undefined}>
              <article
                aria-labelledby={`booking-${b.id}`}
                className="flex overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-sm"
              >
                <StatusStrip status={b.status} label={statusLabel?.(b.status)} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <h3 id={`booking-${b.id}`} className="text-base font-bold text-foreground">
                        <span dir="ltr">#{b.code}</span>
                      </h3>
                      <p className="flex flex-wrap items-center gap-x-5 gap-y-1">
                        <Meta icon={<UserIcon className="size-4" />}>
                          {t("card.guest")}{" "}
                          <span className="font-medium text-foreground">{b.guest}</span>
                        </Meta>
                        <Meta icon={<BuildingIcon className="size-4" />}>{b.unit}</Meta>
                        <Meta icon={<CalendarIcon className="size-4" />}>
                          <span dir="ltr">{riyadhDayOf(b.createdAt) ?? "-"}</span>
                        </Meta>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {lead?.(b, open)}
                      {hasPrice(b.amount) ? (
                        <p
                          className="me-2 text-lg font-extrabold text-foreground"
                          data-amount="true"
                        >
                          {money(b.amount, currency)}
                        </p>
                      ) : (
                        <p
                          className="me-2 inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground"
                          data-no-price
                        >
                          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                          {t("card.noPrice")}
                        </p>
                      )}
                      {menu ? (
                        menu(b)
                      ) : (
                        <RowMenu
                          id={b.id}
                          code={b.code}
                          status={b.status}
                          received={b.received ?? 0}
                          request={{ ...b, hourly: b.duration?.unit === "hours" }}
                        />
                      )}
                      <Link
                        href={hrefOf(filters, { booking: open ? null : b.id })}
                        scroll={false}
                        aria-expanded={open}
                        aria-label={t(open ? "card.collapse" : "card.expand", { code: b.code })}
                        className="flex size-9 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <ChevronDownIcon className={cn("size-4", open && "rotate-180")} />
                      </Link>
                    </div>
                  </div>
                  {note ? <div className="px-4 pb-4 sm:px-5">{note}</div> : null}
                  {open ? <div className="border-t border-border">{details}</div> : null}
                </div>
              </article>
            </li>
          );
        })}
      </ul>
      <Pagination list={list} filters={filters} hrefOf={hrefOf} />
    </section>
  );
}
