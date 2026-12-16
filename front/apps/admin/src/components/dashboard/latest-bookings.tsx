import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { ArrowEndIcon } from "@/components/icons";
import { routes } from "@/components/shell/nav";
import { Link } from "@/i18n/navigation";
import { formatDay, formatNumber, initialOf } from "@/lib/dashboard/format";
import type { BookingStatus, DashboardBooking } from "@/lib/dashboard/types";
import { Panel, PanelHeader, tones, type Tone } from "./panel";

const statusTone: Record<BookingStatus, Tone> = {
  accept: "success",
  pending: "attention",
  payment_pending: "info",
  cancel: "danger",
};

export function StatusPill({ status }: { status: BookingStatus }) {
  const t = useTranslations("admin.dashboard.status");
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-bold",
        tones[statusTone[status]],
      )}
    >
      {t(status)}
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
    </span>
  );
}

/**
 * "Latest bookings": a table from md up, a list on phones. Long names are cut, and the dashboard
 * gives it the full width below 1440 px, so it does not scroll sideways (QA A1).
 */
export function LatestBookings({ bookings }: { bookings: DashboardBooking[] }) {
  const t = useTranslations("admin.dashboard");
  const head = "whitespace-nowrap px-3 py-3 text-start text-xs font-medium text-muted-foreground";
  const cell = "whitespace-nowrap px-3 py-3 text-xs text-muted-foreground";

  return (
    <Panel aria-labelledby="latest-title" className="flex flex-col gap-4 px-0 pb-2 lg:px-0 lg:pb-2">
      <div className="px-5 lg:px-6">
        <PanelHeader
          id="latest-title"
          title={t("latest.title")}
          subtitle={t("latest.subtitle")}
          action={
            <Link
              href={routes.bookings}
              className="inline-flex shrink-0 items-center gap-2 text-sm font-bold text-primary hover:underline"
            >
              {t("latest.viewAll")}
              <ArrowEndIcon className="size-4 rtl:rotate-180" />
            </Link>
          }
        />
      </div>
      {bookings.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm text-muted-foreground">{t("latest.empty")}</p>
      ) : (
        <>
          {/* Phones: one block per booking instead of the wide table. */}
          <ul className="flex flex-col border-t border-border md:hidden">
            {bookings.map((b) => (
              <li key={b.id} className="border-b border-border px-5 py-4 last:border-b-0">
                <Link
                  href={routes.bookings}
                  aria-label={t("latest.view", { code: b.code })}
                  className="flex items-center gap-3"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-sm font-bold text-primary">
                    {initialOf(b.guest)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate text-sm font-bold text-foreground">{b.guest}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {b.unit} · {formatDay(b.arrival)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-sm font-bold text-foreground">
                      {b.amount === null ? "-" : `${formatNumber(b.amount)} ${t("currencyShort")}`}
                    </span>
                    <StatusPill status={b.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[40rem] border-collapse">
              <thead className="border-y border-border">
                <tr>
                  <th scope="col" className={cn(head, "ps-5 lg:ps-6")}>
                    {t("latest.guest")}
                  </th>
                  <th scope="col" className={head}>
                    {t("latest.unit")}
                  </th>
                  <th scope="col" className={head}>
                    {t("latest.arrival")}
                  </th>
                  <th scope="col" className={head}>
                    {t("latest.amount")}
                  </th>
                  <th scope="col" className={head}>
                    {t("latest.status")}
                  </th>
                  <th scope="col" className={cn(head, "pe-5 lg:pe-6")}>
                    <span className="sr-only">{t("latest.viewAll")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id} className="border-b border-border last:border-b-0">
                    <td className={cn(cell, "ps-5 lg:ps-6")}>
                      <div className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-sm font-bold text-primary">
                          {initialOf(b.guest)}
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <span className="max-w-40 truncate text-sm font-bold text-foreground">
                            {b.guest}
                          </span>
                          <span className="text-[0.6875rem] text-muted-foreground" dir="ltr">
                            {b.code}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td className={cn(cell, "max-w-40 truncate")} title={b.unit}>
                      {b.unit}
                    </td>
                    <td className={cell}>{formatDay(b.arrival)}</td>
                    <td className={cn(cell, "whitespace-nowrap font-bold text-foreground")}>
                      {b.amount === null ? "-" : `${formatNumber(b.amount)} ${t("currencyShort")}`}
                    </td>
                    <td className={cell}>
                      <StatusPill status={b.status} />
                    </td>
                    <td className={cn(cell, "pe-5 text-end lg:pe-6")}>
                      <Link
                        href={routes.bookings}
                        aria-label={t("latest.view", { code: b.code })}
                        className="inline-flex size-9 items-center justify-center rounded-md border border-border text-foreground hover:bg-accent"
                      >
                        <ArrowEndIcon className="size-4 rtl:rotate-180" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Panel>
  );
}
