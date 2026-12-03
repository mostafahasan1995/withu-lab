import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  CalendarIcon,
  MapPinIcon,
  WalletIcon,
  type IconComponent,
} from "@/components/business/icons";
import { IconTile, Panel } from "@/components/business/panel";
import { Link } from "@/i18n/navigation";
import {
  bookingsPage,
  customerHref,
  formatDateTime,
  type CustomerDetail,
} from "@/lib/business/customers";
import { formatNumber, riyadhDayOf } from "@/lib/business/format";
import { bookingHref } from "@/lib/business/routes";
import {
  CalendarCheckIcon,
  CustomersIcon,
  EyeIcon,
  IdCardIcon,
  MailIcon,
  PhoneIcon,
} from "./customer-icons";
import { bodyCell, headCell, ListCard, NumberCell, Pager } from "./list-parts";

/**
 * The customer's page (design business-customers 03): totals, the owner's record of the
 * customer, and the customer's bookings with this owner (each opens the booking's page).
 */

function Stat({
  icon,
  label,
  value,
  testId,
}: {
  icon: IconComponent;
  label: string;
  value: ReactNode;
  testId: string;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 px-1 py-2 sm:px-5" data-stat={testId}>
      <IconTile icon={icon} tone="primary" />
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="truncate text-xl font-extrabold text-foreground" dir="ltr">
          {value}
        </span>
      </div>
    </div>
  );
}

function Info({
  icon: Icon,
  label,
  value,
  field,
  ltr,
}: {
  icon: IconComponent;
  label: string;
  value: string | null;
  field: string;
  ltr?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-start gap-2 border-b border-border py-3" data-info={field}>
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="truncate text-sm font-bold text-foreground" dir={ltr ? "ltr" : undefined}>
          {value ?? "-"}
        </span>
      </div>
    </div>
  );
}

export function CustomerDetails({ customer, page }: { customer: CustomerDetail; page: number }) {
  const t = useTranslations("web.business.customers.details");
  const tb = useTranslations("web.business");
  const locale = useLocale();
  const { record } = customer;
  const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(
    customer.totalAmount,
  );
  const bookings = bookingsPage(customer.bookings, page);
  const address = [record.country, record.city].filter(Boolean).join(" - ") || null;
  const accountId = record.accountId ?? "";

  return (
    <div className="flex flex-col gap-4">
      <Panel className="p-3 lg:p-3" aria-label={t("statsLabel")}>
        <div className="flex flex-col divide-y divide-border sm:flex-row sm:divide-x sm:divide-y-0 sm:rtl:divide-x-reverse">
          <Stat icon={WalletIcon} label={t("total")} value={amount} testId="total" />
          <Stat
            icon={CalendarCheckIcon}
            label={t("count")}
            value={formatNumber(customer.bookingsCount)}
            testId="count"
          />
          <Stat
            icon={CalendarIcon}
            label={t("last")}
            value={riyadhDayOf(customer.lastBooking) ?? "-"}
            testId="last"
          />
        </div>
      </Panel>

      <section
        aria-labelledby="customer-info-title"
        className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
      >
        <h2
          id="customer-info-title"
          className="border-b border-border px-5 py-4 text-base font-bold text-foreground lg:px-6"
        >
          {t("info")}
        </h2>
        <div className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,14rem)] lg:p-6">
          <div
            className="flex flex-col gap-5 rounded-xl border border-primary/20 bg-accent p-5 lg:order-last"
            data-customer-card
          >
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-card text-primary">
                <CustomersIcon className="size-5" />
              </span>
              <span className="min-w-0 truncate text-lg font-bold text-primary" data-customer-name>
                {record.name ?? record.company ?? "-"}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <dt className="text-xs text-muted-foreground">{t("type")}</dt>
                <dd className="text-sm font-bold text-foreground">{t(`types.${record.type}`)}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-xs text-muted-foreground">{t("nationality")}</dt>
                <dd className="text-sm font-bold text-foreground">{record.nationality ?? "-"}</dd>
              </div>
            </dl>
          </div>
          <div className="flex min-w-0 flex-col">
            <Info
              icon={IdCardIcon}
              label={t("identity")}
              value={record.identity}
              field="identity"
              ltr
            />
            <Info icon={PhoneIcon} label={t("phone")} value={record.phone} field="phone" ltr />
            <Info icon={MapPinIcon} label={t("address")} value={address} field="address" />
          </div>
          <div className="flex min-w-0 flex-col">
            <Info
              icon={CalendarIcon}
              label={t("birthDate")}
              value={record.birthDate}
              field="birthDate"
              ltr
            />
            <Info icon={MailIcon} label={t("email")} value={customer.email} field="email" ltr />
            {record.company ? (
              <Info icon={IdCardIcon} label={t("company")} value={record.company} field="company" />
            ) : null}
            {record.taxNumber ? (
              <Info
                icon={IdCardIcon}
                label={t("taxNumber")}
                value={record.taxNumber}
                field="taxNumber"
                ltr
              />
            ) : null}
          </div>
        </div>
      </section>

      <ListCard
        id="customer-bookings"
        title={t("bookings")}
        count={t("bookingsCount", { count: customer.bookings.length })}
        footer={
          <Pager
            page={bookings.page}
            lastPage={bookings.lastPage}
            shown={t("shown", { count: bookings.rows.length, total: customer.bookings.length })}
            hrefOf={(n) =>
              n > 1 ? `${customerHref(accountId)}?page=${n}` : customerHref(accountId)
            }
          />
        }
      >
        {bookings.rows.length === 0 ? (
          <p data-state="empty" className="px-6 py-12 text-center text-sm text-muted-foreground">
            {t("noBookings")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[48rem] border-collapse" data-table="customer-bookings">
              <thead className="bg-muted/50">
                <tr>
                  <th scope="col" className={headCell}>
                    {t("columns.number")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("columns.amount")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("columns.property")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("columns.units")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("columns.date")}
                  </th>
                  <th scope="col" className={cn(headCell, "w-16")}>
                    {t("columns.actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {bookings.rows.map((booking) => (
                  <tr
                    key={booking.id}
                    className="border-t border-border"
                    data-booking-row={booking.id}
                  >
                    <td className={bodyCell}>
                      <NumberCell number={booking.number} />
                    </td>
                    <td className={bodyCell}>
                      <span dir="ltr" className="font-bold text-foreground">
                        {booking.amount === null
                          ? "-"
                          : `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(booking.amount)} ${tb("currency")}`}
                      </span>
                    </td>
                    <td className={cn(bodyCell, "whitespace-normal")}>{booking.property ?? "-"}</td>
                    <td className={cn(bodyCell, "whitespace-normal")}>
                      {booking.units.length
                        ? booking.units.join(locale === "ar" ? "، " : ", ")
                        : "-"}
                    </td>
                    <td className={bodyCell}>{formatDateTime(booking.createdAt, locale)}</td>
                    <td className={bodyCell}>
                      <Link
                        href={bookingHref(booking.id)}
                        aria-label={t("view", { number: booking.number ?? "" })}
                        data-view-booking={booking.id}
                        className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <EyeIcon className="size-5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ListCard>
    </div>
  );
}
