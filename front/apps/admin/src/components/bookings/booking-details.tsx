import { cn } from "@withu/ui";
import { Logo } from "@withu/theme/logo";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { BuildingIcon } from "@/components/icons";
import { amountText, stayTime } from "@/lib/bookings/format";
import { qrModules } from "@/lib/bookings/qr";
import type { BookingFull, Party, RentLine } from "@/lib/bookings/types";
import { Amount } from "./amount";
import { CheckIcon, FileIcon, ShieldIcon, UserIcon } from "./booking-icons";

/** A square icon tile of the section titles. */
function Tile({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary",
        className,
      )}
    >
      {children}
    </span>
  );
}

function SectionTitle({
  id,
  icon,
  children,
}: {
  id: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <h2 id={id} className="flex items-center gap-3 text-base font-bold text-foreground">
      <Tile>{icon}</Tile>
      {children}
    </h2>
  );
}

/** Label over value (the party rows and the unit info of the design). */
function Fact({
  label,
  children,
  ltr,
  field,
  className,
}: {
  label: string;
  children: ReactNode;
  ltr?: boolean;
  field?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)} data-field={field}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-bold break-words text-foreground" dir={ltr ? "ltr" : undefined}>
        <span className={ltr ? "inline-block" : undefined}>{children ?? "-"}</span>
      </dd>
    </div>
  );
}

/** The booking number as a QR code, drawn as SVG cells (theme colours). */
function QrCode({ text, label }: { text: string; label: string }) {
  const modules = qrModules(text);
  if (!modules) return null;
  const size = modules.length;
  const cells = modules.flatMap((row, y) =>
    row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : [])),
  );
  return (
    <span className="flex rounded-lg border border-border bg-card p-1.5">
      <svg
        viewBox={`-1 -1 ${size + 2} ${size + 2}`}
        role="img"
        aria-label={label}
        data-qr={text}
        className="size-16 text-foreground"
        shapeRendering="crispEdges"
      >
        <path d={cells.join("")} fill="currentColor" />
      </svg>
    </span>
  );
}

function PartyRow({
  icon,
  title,
  party,
  kind,
}: {
  icon: ReactNode;
  title: string;
  party: Party;
  kind: "lessor" | "guest";
}) {
  const t = useTranslations("admin.bookings.page");
  const cell = "px-4 py-3 sm:border-s sm:border-border";
  return (
    <section
      aria-label={title}
      data-party={kind}
      className="grid overflow-hidden rounded-xl border border-border sm:grid-cols-[minmax(0,13rem)_repeat(4,minmax(0,1fr))] print:grid-cols-[minmax(0,10rem)_repeat(4,minmax(0,1fr))]"
    >
      <div className="flex items-center gap-3 bg-muted/60 px-4 py-3">
        <Tile>{icon}</Tile>
        <dl className="min-w-0">
          <Fact label={title} field={`${kind}-name`}>
            {party.name}
          </Fact>
        </dl>
      </div>
      {kind === "lessor" ? (
        <>
          <dl className={cell}>
            <Fact label={t("commercialRegister")} ltr field="commercial-register">
              {party.commercialRegister}
            </Fact>
          </dl>
          <dl className={cell}>
            <Fact label={t("taxNumber")} ltr field="tax-number">
              {party.taxNumber}
            </Fact>
          </dl>
        </>
      ) : (
        <>
          <dl className={cell}>
            <Fact label={t("identity")} ltr field="identity">
              {party.identity}
            </Fact>
          </dl>
          <dl className={cell}>
            <Fact label={t("nationality")} field="nationality">
              {party.nationality}
            </Fact>
          </dl>
        </>
      )}
      <dl className={cell}>
        <Fact label={t("phone")} ltr>
          {party.phone}
        </Fact>
      </dl>
      <dl className={cell}>
        <Fact label={t("address")}>{party.address}</Fact>
      </dl>
    </section>
  );
}

function RentTable({ lines }: { lines: RentLine[] }) {
  const t = useTranslations("admin.bookings.page");
  const kinds = useTranslations("admin.bookings.rentKinds");
  if (!lines.length) return <p className="text-sm text-muted-foreground">{t("noRent")}</p>;
  const head = "px-4 py-3 text-start text-xs font-medium text-muted-foreground";
  const cell = "px-4 py-3 text-sm text-foreground";
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[26.25rem] border-collapse" data-rent-table="true">
        <thead className="bg-muted/60">
          <tr>
            <th scope="col" className={head}>
              {t("description")}
            </th>
            <th scope="col" className={head}>
              {t("rentValue")}
            </th>
            <th scope="col" className={head}>
              {t("lineTotal")}
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line, i) => (
            <tr
              key={`${line.kind}-${i}`}
              className="border-t border-border"
              data-rent-line={line.kind}
            >
              <td className={cell}>
                <span className="font-medium">
                  {line.kind === "service" ? (line.title ?? kinds("service")) : kinds(line.kind)}
                </span>{" "}
                <span className="text-xs text-muted-foreground" dir="ltr">
                  {line.count}x{line.price === null ? "-" : amountText(line.price)}
                </span>
              </td>
              <td className={cell}>
                <Amount value={line.price} className="text-sm" />
              </td>
              <td className={cell}>
                <Amount value={line.total} className="text-sm" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Content styles of the rich texts (as in the web booking page; tokens only). */
const richClass = cn(
  "px-5 py-4 text-sm leading-7 break-words text-foreground",
  "[&_h1]:my-2 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:my-2 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:my-2 [&_h3]:text-base [&_h3]:font-bold [&_h4]:font-bold [&_p]:my-1",
  "[&_ul]:my-1 [&_ul]:list-disc [&_ul]:ps-6 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:ps-6",
  "[&_blockquote]:my-2 [&_blockquote]:border-s-4 [&_blockquote]:border-border-strong [&_blockquote]:ps-3 [&_blockquote]:text-muted-foreground",
  "[&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:text-xs [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:text-xs",
  "[&_mark]:rounded-sm [&_mark]:bg-highlight/40 [&_mark]:text-foreground",
);

/** A titled box of rich HTML (already cleaned, see src/lib/bookings/rich-html.ts). */
function TextBox({
  id,
  icon,
  title,
  html,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  html: string | null;
}) {
  const t = useTranslations("admin.bookings.page");
  return (
    <section
      aria-labelledby={id}
      className="overflow-hidden rounded-xl border border-border break-inside-avoid-page"
    >
      <h3
        id={id}
        className="flex items-center gap-3 border-b border-border px-4 py-3 text-sm font-bold"
      >
        <Tile className="bg-accent">{icon}</Tile>
        {title}
      </h3>
      {html ? (
        <div
          className={richClass}
          data-rich-html={id}
          // Clean HTML only: rebuilt from the contracts allow list, no style or event attributes.
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <p className="px-5 py-4 text-sm text-muted-foreground">{t("none")}</p>
      )}
    </section>
  );
}

/** The booking page (design -4): parties, unit, period, features, rent table, money, terms. */
export function BookingDetailsPage({ booking: b }: { booking: BookingFull }) {
  const t = useTranslations("admin.bookings.page");
  const tb = useTranslations("admin.bookings");
  const tc = useTranslations("common");
  const hourly = b.rentType === "hour";
  const count = b.duration?.count ?? 0;
  const summary: [string, string, number | null][] = [
    ["discount", t("discount"), b.price.discount],
    ["tax", b.taxRate ? t("taxRate", { rate: b.taxRate }) : t("tax"), b.price.tax],
    // Not in the design's sample (it has none); shown only when the booking has insurance.
    ...(b.price.insurance
      ? [["insurance", t("insurance"), b.price.insurance] as [string, string, number | null]]
      : []),
    ["received", t("received"), b.price.received],
    ["remaining", t("remaining"), b.price.remaining],
  ];

  return (
    <article
      aria-labelledby="booking-number"
      data-booking-page={b.id}
      className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm print:rounded-none print:border-0 print:shadow-none"
    >
      <header className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-4 border-b border-border px-5 py-4 sm:px-6">
        <span aria-hidden="true" className="absolute inset-y-6 start-0 w-1 rounded-e bg-primary" />
        <div className="flex items-center gap-3">
          <Tile className="size-11 bg-accent">
            <FileIcon className="size-5" />
          </Tile>
          <div className="flex flex-col">
            <span className="text-xs text-muted-foreground">{t("number")}</span>
            <span id="booking-number" className="text-lg font-extrabold text-foreground" dir="ltr">
              #{b.code}
            </span>
          </div>
        </div>
        <Logo title={tc("appName")} className="h-9" />
        <div className="flex justify-end">
          <QrCode text={b.code} label={t("qr", { code: b.code })} />
        </div>
      </header>

      <div className="flex flex-col gap-3 px-5 py-4 sm:px-6">
        <PartyRow
          icon={<BuildingIcon className="size-5" />}
          title={t("lessor")}
          party={b.lessor}
          kind="lessor"
        />
        <PartyRow
          icon={<UserIcon className="size-5" />}
          title={t("guest")}
          party={b.guestInfo}
          kind="guest"
        />
      </div>

      <div className="grid border-t border-border lg:grid-cols-[minmax(0,1fr)_22rem] print:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="flex min-w-0 flex-col gap-6 px-5 py-6 sm:px-6">
          <section aria-labelledby="unit-info" className="flex flex-col gap-4">
            <SectionTitle id="unit-info" icon={<BuildingIcon className="size-4" />}>
              {t("unit")}
            </SectionTitle>
            <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
              <Fact label={t("property")}>{b.property}</Fact>
              <Fact label={t("unitTitle")}>{b.unit}</Fact>
              <Fact label={t("unitNumber")} field="unit-number">
                {b.unitNumber}
              </Fact>
              <Fact label={t("source")}>{b.source ? tb(`source.${b.source}`) : null}</Fact>
              <Fact label={t("address")} className="md:col-span-2">
                {b.address}
              </Fact>
            </dl>
            <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/40 px-6 py-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">{t("from")}</span>
                <span className="font-bold text-foreground" dir="ltr" data-field="check-in">
                  {stayTime(b.checkIn, hourly)}
                </span>
              </div>
              <div className="flex flex-1 items-center gap-3 text-xs font-bold text-primary">
                <span className="h-px flex-1 bg-border" />
                <span data-field="days">
                  {count ? tb(hourly ? "duration.hours" : "duration.days", { count }) : "-"}
                </span>
                <span className="h-px flex-1 bg-border" />
              </div>
              <div className="flex flex-col gap-1 text-end">
                <span className="text-xs text-muted-foreground">{t("to")}</span>
                <span className="font-bold text-foreground" dir="ltr" data-field="check-out">
                  {stayTime(b.checkOut, hourly)}
                </span>
              </div>
            </div>
          </section>

          <section
            aria-labelledby="unit-features"
            className="flex flex-col gap-3 border-t border-border pt-6"
          >
            <SectionTitle id="unit-features" icon={<CheckIcon className="size-4" />}>
              {t("features")}
            </SectionTitle>
            {b.features.length ? (
              <ul className="flex flex-wrap gap-x-6 gap-y-2" data-features="true">
                {b.features.map((name) => (
                  <li
                    key={name}
                    className="flex items-center gap-2 text-sm font-bold text-foreground"
                  >
                    <CheckIcon className="size-4 text-primary" />
                    {name}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("none")}</p>
            )}
          </section>

          <section
            aria-labelledby="rent-details"
            className="flex flex-col gap-3 border-t border-border pt-6"
          >
            <SectionTitle id="rent-details" icon={<FileIcon className="size-4" />}>
              {t("rent")}
            </SectionTitle>
            <RentTable lines={b.rentLines} />
          </section>
        </div>

        <aside
          aria-labelledby="money-summary"
          className="flex flex-col gap-4 border-t border-border px-5 py-6 sm:px-6 lg:border-s lg:border-t-0 print:border-s print:border-t-0"
        >
          <SectionTitle id="money-summary" icon={<FileIcon className="size-4" />}>
            {t("summary")}
          </SectionTitle>
          <div className="flex flex-col items-center gap-1 rounded-xl border border-primary/20 bg-accent px-4 py-5 text-center">
            <span className="text-xs text-muted-foreground">{t("final")}</span>
            <span className="text-3xl font-extrabold text-primary" data-field="final">
              {b.price.final === null ? "-" : amountText(b.price.final)}
            </span>
            <span className="text-xs font-bold text-primary">{tb("currency")}</span>
          </div>
          <dl className="flex flex-col divide-y divide-border">
            {summary.map(([key, label, value]) => (
              <div
                key={key}
                className="flex items-center justify-between gap-3 py-3 text-sm"
                data-field={key}
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd>
                  <Amount value={value} className="text-sm" />
                </dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>

      <section
        aria-labelledby="terms"
        className="flex flex-col gap-4 border-t border-border px-5 py-6 sm:px-6"
      >
        <SectionTitle id="terms" icon={<ShieldIcon className="size-4" />}>
          {t("terms")}
        </SectionTitle>
        <TextBox
          id="cancel-policy"
          icon={<ShieldIcon className="size-4" />}
          title={t("cancelPolicy")}
          html={b.terms.cancellationPolicy}
        />
        <TextBox
          id="conditions"
          icon={<FileIcon className="size-4" />}
          title={t("conditions")}
          html={b.terms.conditions}
        />
      </section>
    </article>
  );
}
