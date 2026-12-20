import { cn } from "@withu/ui";
import { Logo } from "@withu/theme/logo";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { BuildingIcon } from "@/components/business/icons";
import { money } from "@/lib/business/format";
import { groupedRentLines } from "@/lib/business/map";
import { qrModules } from "@/lib/business/qr";
import type { BookingFull, MoneySummary, Party, RentLine, Stay } from "@/lib/business/types";
import { CheckIcon, FileIcon, ReceiptIcon, ShieldIcon, UserIcon } from "./booking-icons";
import { stayTime } from "./booking-expanded";
import { StatusStrip } from "./bookings-list";

/**
 * A square icon tile: "soft" (accent fill) beside the booking number and the terms boxes,
 * "outline" (card with a border) beside the section titles and the parties.
 */
function Tile({
  children,
  variant = "outline",
  className,
}: {
  children: ReactNode;
  variant?: "soft" | "outline";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-lg text-primary",
        variant === "soft" ? "bg-accent" : "border border-border bg-card",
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

/** Label over value (the party rows and the unit info). */
function Fact({
  label,
  children,
  ltr,
  className,
  field,
}: {
  label: string;
  children: ReactNode;
  ltr?: boolean;
  className?: string;
  field?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)} data-fact={field}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className="text-sm font-bold break-words text-foreground"
        dir={ltr ? "ltr" : undefined}
        data-field={field}
      >
        {children ?? "-"}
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
    <svg
      viewBox={`-2 -2 ${size + 4} ${size + 4}`}
      role="img"
      aria-label={label}
      className="size-16 rounded-md bg-card text-foreground sm:size-18"
      shapeRendering="crispEdges"
    >
      <path d={cells.join("")} fill="currentColor" />
    </svg>
  );
}

/** The fact cells of a party row: side by side with a hairline between them from `md`. */
const partyCell =
  "md:px-4 md:[&:not(:first-child)]:border-s md:[&:not(:first-child)]:border-border";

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
  const t = useTranslations("web.business.bookings.page");
  return (
    <section
      aria-label={title}
      data-party={kind}
      className="grid overflow-hidden rounded-xl border border-border break-inside-avoid md:grid-cols-[minmax(0,15rem)_1fr] print:grid-cols-[minmax(0,12rem)_1fr]"
    >
      <div className="flex items-center gap-3 bg-muted/60 px-4 py-4 md:border-e md:border-border">
        <Tile>{icon}</Tile>
        <dl className="flex min-w-0 flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{title}</dt>
          <dd className="text-base font-extrabold break-words text-foreground" data-field="name">
            {party.name ?? "-"}
          </dd>
        </dl>
      </div>
      <dl className="grid grid-cols-2 gap-4 px-4 py-4 md:grid-cols-4 md:gap-0 md:px-0 print:grid-cols-4">
        {kind === "lessor" ? (
          <>
            <Fact label={t("commercialRegister")} ltr className={partyCell} field="cr">
              {party.commercialRegister}
            </Fact>
            <Fact label={t("taxNumber")} ltr className={partyCell} field="tax-number">
              {party.taxNumber}
            </Fact>
          </>
        ) : (
          <>
            <Fact label={t("identity")} ltr className={partyCell} field="identity">
              {party.identity}
            </Fact>
            <Fact label={t("nationality")} className={partyCell} field="nationality">
              {party.nationality}
            </Fact>
          </>
        )}
        <Fact label={t("phone")} ltr className={partyCell} field="phone">
          {party.phone}
        </Fact>
        <Fact label={t("address")} className={partyCell} field="address">
          {party.address}
        </Fact>
      </dl>
    </section>
  );
}

/** "3 ليالٍ" / "17 يوم" / "4 ساعات" of the period strip. */
function useStayText() {
  const tb = useTranslations("web.business.bookings");
  return (stay: Stay | null) => (stay ? tb(`duration.${stay.unit}`, { count: stay.count }) : "-");
}

/** Rent rows grouped by day and price ("الخميس 3×750"), then the services; no unit names. */
function RentTable({ lines }: { lines: RentLine[] }) {
  const t = useTranslations("web.business.bookings.page");
  const kinds = useTranslations("web.business.bookings.rentKinds");
  const currency = useTranslations("web.business")("currencyShort");
  if (!lines.length) return <p className="text-sm text-muted-foreground">{t("noRent")}</p>;
  const head = "px-4 py-3 text-start text-xs font-medium text-muted-foreground";
  const cell = "px-4 py-3.5 text-sm text-foreground";
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[26.25rem] border-collapse" data-rent-table="true">
        <thead className="bg-muted/60">
          <tr>
            <th scope="col" className={head}>
              {t("description")}
            </th>
            <th scope="col" className={head}>
              {t("unitPrice")}
            </th>
            <th scope="col" className={head}>
              {t("lineTotal")}
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line, i) => (
            <tr
              key={`${line.kind}-${line.title ?? ""}-${line.price ?? ""}-${i}`}
              className="border-t border-border"
              data-rent-row={line.kind}
            >
              <td className={cell}>
                <span className="font-medium" data-cell="label">
                  {line.kind === "service" ? line.title : kinds(line.kind)}
                </span>{" "}
                <span className="ms-1 text-xs text-muted-foreground" dir="ltr" data-cell="count">
                  {line.count}×{line.price ?? "-"}
                </span>
              </td>
              <td className={cn(cell, "font-bold")} data-cell="price">
                {money(line.price, currency)}
              </td>
              <td className={cn(cell, "font-bold")} data-cell="total">
                {money(line.total, currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** An amount with its currency in small letters, as in the design ("8,750 SAR"). */
function Amount({ value, currency }: { value: number | null; currency: string }) {
  if (value === null) return <>-</>;
  return (
    <>
      <span data-amount={value}>{money(value, "").trim()}</span>{" "}
      <span className="text-xs font-bold">{currency}</span>
    </>
  );
}

function SummaryLine({
  line,
  label,
  value,
  tone,
}: {
  line: string;
  label: ReactNode;
  value: number | null;
  tone?: "success" | "destructive";
}) {
  const currency = useTranslations("web.business")("currencyShort");
  return (
    <div
      className="flex items-center justify-between gap-3 py-3.5 text-sm"
      data-line={line}
      data-field={line}
    >
      <dt className="min-w-0 text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "shrink-0 font-bold whitespace-nowrap",
          tone === "success"
            ? "text-success"
            : tone === "destructive"
              ? "text-destructive"
              : "text-foreground",
        )}
      >
        <Amount value={value} currency={currency} />
      </dd>
    </div>
  );
}

/**
 * The money card: the total (with the total before the discount struck through when there is a
 * discount), then the rent of each unit, services, coupon, discount, platform fee, VAT, received
 * and remaining. Every amount comes from the API (see `summaryOf` in src/lib/business/map.ts).
 */
function MoneyCard({
  summary: s,
  stay,
  taxRate,
}: {
  summary: MoneySummary;
  stay: Stay | null;
  taxRate: number | null;
}) {
  const t = useTranslations("web.business.bookings.page");
  const currency = useTranslations("web.business")("currencyShort");
  const unit = stay?.unit ?? "nights";
  return (
    <>
      <div
        className="flex flex-col items-center gap-1 rounded-xl border border-border bg-accent px-4 py-5 text-center break-inside-avoid"
        data-total="true"
      >
        <span className="text-xs text-muted-foreground">{t("final")}</span>
        <span className="flex flex-wrap items-baseline justify-center gap-x-2">
          <span
            className="text-3xl font-extrabold text-primary"
            data-field="final"
            data-amount={s.final ?? undefined}
          >
            {s.final === null ? "-" : money(s.final, "").trim()}
          </span>
          {s.beforeDiscount !== null ? (
            <del
              className="text-sm font-bold text-destructive"
              data-field="before-discount"
              data-amount={s.beforeDiscount}
            >
              <span className="sr-only">{t("beforeDiscount")} </span>
              {money(s.beforeDiscount, "").trim()}
            </del>
          ) : null}
        </span>
        <span className="text-xs font-bold text-primary">{currency}</span>
      </div>
      <dl className="flex flex-col divide-y divide-border" data-summary="true">
        {s.rent.map((rent, i) => (
          <SummaryLine
            key={`${rent.title ?? ""}-${i}`}
            line="rent"
            label={t.rich(`rentOf.${unit}`, {
              unit: rent.title ?? t("unitTitle"),
              count: rent.count,
              // Isolated, so a name in the other script keeps "× 17" on its side.
              name: (chunks) => <bdi>{chunks}</bdi>,
            })}
            value={rent.total}
          />
        ))}
        {s.services !== null ? (
          <SummaryLine line="services" label={t("services")} value={s.services} />
        ) : null}
        {s.coupon !== null ? (
          <SummaryLine line="coupon" label={t("coupon")} value={s.coupon} />
        ) : null}
        <SummaryLine
          line="discount"
          label={
            s.discountPercent !== null
              ? t("discountRate", { rate: s.discountPercent })
              : t("discount")
          }
          value={s.discount}
        />
        {s.commission !== null ? (
          <SummaryLine
            line="commission"
            label={
              s.commissionRate !== null
                ? t("commissionRate", { rate: s.commissionRate })
                : t("commission")
            }
            value={s.commission}
          />
        ) : null}
        <SummaryLine
          line="tax"
          label={taxRate ? t("taxRate", { rate: taxRate }) : t("tax")}
          value={s.tax}
        />
        <SummaryLine line="received" label={t("received")} value={s.received} tone="success" />
        <SummaryLine
          line="remaining"
          label={t("remaining")}
          value={s.remaining}
          tone="destructive"
        />
      </dl>
    </>
  );
}

/** Content styles of the rich texts (as in the terms and contract editors; tokens only). */
const richClass = cn(
  "px-5 py-4 text-sm leading-7 break-words text-foreground",
  "[&_h1]:my-2 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:my-2 [&_h2]:text-base [&_h2]:font-bold [&_h3]:my-2 [&_h3]:text-sm [&_h3]:font-bold [&_h4]:font-bold [&_p]:my-1 [&_strong]:font-bold",
  "[&_ul]:my-1 [&_ul]:list-disc [&_ul]:ps-6 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:ps-6 [&_li]:my-1 [&_li]:ps-1",
  "[&_blockquote]:my-2 [&_blockquote]:border-s-4 [&_blockquote]:border-border-strong [&_blockquote]:ps-3 [&_blockquote]:text-muted-foreground",
  "[&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:text-xs [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:text-xs",
  "[&_mark]:rounded-sm [&_mark]:bg-highlight/40 [&_mark]:text-foreground",
);

/** A titled box: rich HTML (already cleaned, see src/lib/business/rich-html.ts) or plain text. */
function TextBox({
  id,
  icon,
  title,
  text,
  html,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  text?: string | null;
  html?: string | null;
}) {
  const t = useTranslations("web.business.bookings.page");
  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-xl border border-border">
      <h3
        id={id}
        className="flex items-center gap-3 border-b border-border px-5 py-4 text-sm font-bold"
      >
        <Tile variant="soft">{icon}</Tile>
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
        <p className="px-5 py-4 text-sm leading-7 whitespace-pre-line text-foreground">
          {text ?? t("none")}
        </p>
      )}
    </section>
  );
}

/**
 * The booking page (design "booking details v2"): number with status, QR and logo; lessor and
 * guest; unit and period; features; rent table grouped by day; money card; terms, cancellation
 * policy, contract and notes. Printable (the same layout on paper).
 */
export function BookingDetailsPage({
  booking: b,
  statusLabel,
}: {
  booking: BookingFull;
  /** Status name of the badge (default: the business one; the guest's page has its own). */
  statusLabel?: string;
}) {
  const t = useTranslations("web.business.bookings.page");
  const tb = useTranslations("web.business.bookings");
  const tc = useTranslations("common");
  const stayText = useStayText();
  const hourly = b.rentType === "hour";

  return (
    <article
      aria-labelledby="booking-number"
      data-booking-page={b.id}
      className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm print:rounded-none print:border-0 print:shadow-none"
    >
      <header
        data-accent="true"
        className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-border px-5 py-5 before:absolute before:inset-y-6 before:start-0 before:w-1 before:rounded-e-full before:bg-primary sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:px-6 print:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
      >
        <div className="flex min-w-0 items-center gap-3">
          <Tile variant="soft" className="size-11">
            <FileIcon className="size-5" />
          </Tile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">{t("number")}</span>
            <span id="booking-number" className="text-xl font-extrabold text-foreground" dir="ltr">
              #{b.code}
            </span>
          </div>
          <span className="flex min-h-12 overflow-hidden rounded-md" data-status-badge="true">
            <StatusStrip status={b.status} label={statusLabel} />
          </span>
        </div>
        <Logo
          title={tc("appName")}
          className="hidden h-9 justify-self-center sm:block print:block"
        />
        <div className="justify-self-end rounded-xl border border-border p-1.5">
          <QrCode text={b.code} label={t("qr", { code: b.code })} />
        </div>
      </header>

      <div className="flex flex-col gap-3 px-5 py-5 sm:px-6">
        <PartyRow
          icon={<BuildingIcon className="size-4" />}
          title={t("lessor")}
          party={b.lessor}
          kind="lessor"
        />
        <PartyRow
          icon={<UserIcon className="size-4" />}
          title={t("guest")}
          party={b.guestInfo}
          kind="guest"
        />
      </div>

      <div className="grid border-t border-border lg:grid-cols-[minmax(0,1fr)_21.5rem] print:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="flex min-w-0 flex-col gap-6 px-5 py-6 sm:px-6">
          <section aria-labelledby="unit-info" className="flex flex-col gap-5 break-inside-avoid">
            <SectionTitle id="unit-info" icon={<BuildingIcon className="size-4" />}>
              {t("unit")}
            </SectionTitle>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-3 print:grid-cols-3">
              <Fact label={t("property")} field="property">
                {b.property}
              </Fact>
              <Fact label={t("unitTitle")} field="unit">
                {b.unit}
              </Fact>
              <Fact label={t("unitNumber")} field="unit-number">
                {b.unitNumber}
              </Fact>
              <Fact label={t("source")} field="source">
                {b.source ? tb(`source.${b.source}`) : null}
              </Fact>
              <Fact label={t("address")} field="unit-address">
                {b.address}
              </Fact>
            </dl>
            <div
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 px-4 py-4 sm:px-8"
              data-period="true"
            >
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">{t("from")}</span>
                <span className="font-bold text-foreground" dir="ltr" data-field="check-in">
                  {stayTime(b.checkIn, hourly)}
                </span>
              </div>
              <div className="flex flex-1 items-center justify-center gap-2 text-xs font-bold text-primary sm:gap-3">
                <span aria-hidden="true" className="h-px w-full max-w-32 bg-border-strong" />
                <span className="shrink-0" data-field="stay" data-stay-unit={b.stay?.unit}>
                  {stayText(b.stay)}
                </span>
                <span aria-hidden="true" className="h-px w-full max-w-32 bg-border-strong" />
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
            className="flex flex-col gap-4 border-t border-border pt-6 break-inside-avoid"
          >
            <SectionTitle id="unit-features" icon={<CheckIcon className="size-4" />}>
              {t("features")}
            </SectionTitle>
            {b.features.length ? (
              <ul
                className="grid grid-cols-2 gap-3 md:grid-cols-3 print:grid-cols-3"
                data-features="true"
              >
                {b.features.map((name) => (
                  <li
                    key={name}
                    data-feature={name}
                    className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-center text-sm font-bold text-foreground"
                  >
                    <span className="min-w-0 break-words">{name}</span>
                    <CheckIcon className="size-4 shrink-0 text-primary" />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("none")}</p>
            )}
          </section>

          <section
            aria-labelledby="rent-details"
            className="flex flex-col gap-4 border-t border-border pt-6"
          >
            <SectionTitle id="rent-details" icon={<ReceiptIcon className="size-4" />}>
              {t("rent")}
            </SectionTitle>
            <RentTable lines={groupedRentLines(b.rentLines)} />
          </section>
        </div>

        <aside
          aria-labelledby="money-summary"
          className="flex flex-col gap-5 border-t border-border px-5 py-6 sm:px-6 lg:border-s lg:border-t-0 print:border-s print:border-t-0"
        >
          <SectionTitle id="money-summary" icon={<ReceiptIcon className="size-4" />}>
            {t("summary")}
          </SectionTitle>
          <MoneyCard summary={b.summary} stay={b.stay} taxRate={b.taxRate} />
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
        {b.contract ? (
          <TextBox
            id="contract"
            icon={<FileIcon className="size-4" />}
            title={t("contract")}
            html={b.contract}
          />
        ) : null}
        {b.notes.length ? (
          <TextBox
            id="notes"
            icon={<FileIcon className="size-4" />}
            title={t("notes")}
            text={b.notes.join("\n")}
          />
        ) : null}
      </section>
    </article>
  );
}
