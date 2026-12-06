import { cn } from "@withu/ui";
import { Logo } from "@withu/theme/logo";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { BuildingIcon, CalendarIcon } from "@/components/business/icons";
import { money } from "@/lib/business/format";
import { qrModules } from "@/lib/business/qr";
import type { BookingFull, Party, RentLine } from "@/lib/business/types";
import { CheckIcon, FileIcon, ShieldIcon, UserIcon } from "./booking-icons";
import { stayTime } from "./booking-expanded";
import { StatusStrip } from "./bookings-list";

/** A square icon tile of the section titles. */
function Tile({ children }: { children: ReactNode }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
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

/** Label over value (the party rows and the unit info of design 04). */
function Fact({ label, children, ltr }: { label: string; children: ReactNode; ltr?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm font-bold text-foreground" dir={ltr ? "ltr" : undefined}>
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
      className="size-20 rounded-md bg-card text-foreground"
      shapeRendering="crispEdges"
    >
      <path d={cells.join("")} fill="currentColor" />
    </svg>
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
  const t = useTranslations("web.business.bookings.page");
  return (
    <section
      aria-label={title}
      data-party={kind}
      className="grid overflow-hidden rounded-xl border border-border sm:grid-cols-[minmax(0,14rem)_1fr]"
    >
      <div className="flex items-center gap-3 bg-muted/60 px-4 py-3">
        <Tile>{icon}</Tile>
        <dl className="min-w-0">
          <Fact label={title}>{party.name}</Fact>
        </dl>
      </div>
      <dl className="grid grid-cols-2 gap-4 px-4 py-3 md:grid-cols-4">
        {kind === "lessor" ? (
          <>
            <Fact label={t("commercialRegister")} ltr>
              {party.commercialRegister}
            </Fact>
            <Fact label={t("taxNumber")} ltr>
              {party.taxNumber}
            </Fact>
          </>
        ) : (
          <>
            <Fact label={t("identity")} ltr>
              {party.identity}
            </Fact>
            <Fact label={t("nationality")}>{party.nationality}</Fact>
          </>
        )}
        <Fact label={t("phone")} ltr>
          {party.phone}
        </Fact>
        <Fact label={t("address")}>{party.address}</Fact>
      </dl>
    </section>
  );
}

function RentTable({ lines }: { lines: RentLine[] }) {
  const t = useTranslations("web.business.bookings.page");
  const kinds = useTranslations("web.business.bookings.rentKinds");
  const currency = useTranslations("web.business")("currencyShort");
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
            <tr key={`${line.kind}-${i}`} className="border-t border-border">
              <td className={cell}>
                <span className="font-medium">
                  {line.kind === "service" ? line.title : kinds(line.kind)}
                </span>{" "}
                <span className="text-xs text-muted-foreground" dir="ltr">
                  {line.count}×{line.price ?? "-"}
                </span>
                {line.kind !== "service" && line.title ? (
                  <span className="block text-xs text-muted-foreground">{line.title}</span>
                ) : null}
              </td>
              <td className={cn(cell, "font-bold")}>{money(line.price, currency)}</td>
              <td className={cn(cell, "font-bold")}>{money(line.total, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Content styles of the rich texts (as in the terms and contract editors; tokens only). */
const richClass = cn(
  "px-4 py-4 text-sm leading-7 break-words text-foreground",
  "[&_h1]:my-2 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:my-2 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:my-2 [&_h3]:text-base [&_h3]:font-bold [&_h4]:font-bold [&_p]:my-1",
  "[&_ul]:my-1 [&_ul]:list-disc [&_ul]:ps-6 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:ps-6",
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
        className="flex items-center gap-3 border-b border-border px-4 py-3 text-sm font-bold"
      >
        <Tile>{icon}</Tile>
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
        <p className="px-4 py-4 text-sm leading-7 whitespace-pre-line text-foreground">
          {text ?? t("none")}
        </p>
      )}
    </section>
  );
}

/** The booking page (design 04): parties, unit, period, features, rent table, money, terms. */
export function BookingDetailsPage({ booking: b }: { booking: BookingFull }) {
  const t = useTranslations("web.business.bookings.page");
  const tb = useTranslations("web.business.bookings");
  const tc = useTranslations("common");
  const currency = useTranslations("web.business")("currencyShort");
  const hourly = b.rentType === "hour";
  const count = b.duration?.count ?? 0;

  return (
    <article
      aria-labelledby="booking-number"
      data-booking-page={b.id}
      className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm print:border-0 print:shadow-none"
    >
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-5 sm:px-6">
        <div className="flex items-center gap-3">
          <Tile>
            <FileIcon className="size-5" />
          </Tile>
          <div className="flex flex-col">
            <span className="text-xs text-muted-foreground">{t("number")}</span>
            <span id="booking-number" className="text-xl font-extrabold text-foreground" dir="ltr">
              #{b.code}
            </span>
          </div>
          <span className="flex h-12 overflow-hidden rounded-md">
            <StatusStrip status={b.status} />
          </span>
        </div>
        <Logo title={tc("appName")} className="hidden h-9 sm:block" />
        <QrCode text={b.code} label={t("qr", { code: b.code })} />
      </header>

      <div className="flex flex-col gap-3 px-5 py-5 sm:px-6">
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

      <div className="grid border-t border-border lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6 px-5 py-6 sm:px-6">
          <section aria-labelledby="unit-info" className="flex flex-col gap-4">
            <SectionTitle id="unit-info" icon={<BuildingIcon className="size-5" />}>
              {t("unit")}
            </SectionTitle>
            <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
              <Fact label={t("property")}>{b.property}</Fact>
              <Fact label={t("unitTitle")}>{b.unit}</Fact>
              <Fact label={t("unitNumber")}>{b.unitNumber}</Fact>
              <Fact label={t("source")}>{b.source ? tb(`source.${b.source}`) : null}</Fact>
              <Fact label={t("address")}>{b.address}</Fact>
              <Fact label={t("rentType")}>{b.rentType ? tb(`rentTypes.${b.rentType}`) : null}</Fact>
            </dl>
            <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/40 px-5 py-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">{t("from")}</span>
                <span className="font-bold text-foreground" dir="ltr" data-field="check-in">
                  {stayTime(b.checkIn, hourly)}
                </span>
              </div>
              <div className="flex flex-1 items-center gap-2 text-xs font-bold text-primary">
                <span className="h-px flex-1 bg-border" />
                <CalendarIcon className="size-4" />
                {count ? tb(hourly ? "duration.hours" : "duration.nights", { count }) : "-"}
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
            <SectionTitle id="unit-features" icon={<CheckIcon className="size-5" />}>
              {t("features")}
            </SectionTitle>
            {b.features.length ? (
              <ul className="flex flex-wrap gap-x-6 gap-y-2">
                {b.features.map((name) => (
                  <li
                    key={name}
                    className="flex items-center gap-2 text-sm font-medium text-foreground"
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
            <SectionTitle id="rent-details" icon={<FileIcon className="size-5" />}>
              {t("rent")}
            </SectionTitle>
            <RentTable lines={b.rentLines} />
          </section>
        </div>

        <aside
          aria-labelledby="money-summary"
          className="flex flex-col gap-4 border-t border-border px-5 py-6 sm:px-6 lg:border-s lg:border-t-0"
        >
          <SectionTitle id="money-summary" icon={<FileIcon className="size-5" />}>
            {t("summary")}
          </SectionTitle>
          <div className="flex flex-col items-center gap-1 rounded-xl border border-border bg-accent px-4 py-5 text-center">
            <span className="text-xs text-muted-foreground">{t("final")}</span>
            <span className="text-3xl font-extrabold text-primary" data-field="final">
              {b.price.final === null ? "-" : money(b.price.final, "").trim()}
            </span>
            <span className="text-xs font-bold text-primary">{currency}</span>
          </div>
          <dl className="flex flex-col divide-y divide-border">
            {[
              ["discount", b.price.discount],
              ["tax", b.price.tax],
              ["insurance", b.price.insurance],
              ["received", b.price.received],
              ["remaining", b.price.remaining],
            ].map(([key, value]) => (
              <div
                key={key as string}
                className="flex items-center justify-between gap-3 py-3 text-sm"
                data-field={key as string}
              >
                <dt className="text-muted-foreground">
                  {key === "tax" && b.taxRate
                    ? t("taxRate", { rate: b.taxRate })
                    : t(key as string)}
                </dt>
                <dd className="font-bold text-foreground">
                  {money(value as number | null, currency)}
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
        <SectionTitle id="terms" icon={<ShieldIcon className="size-5" />}>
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
