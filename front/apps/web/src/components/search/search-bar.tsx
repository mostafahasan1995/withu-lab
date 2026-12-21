"use client";

import { Button, cn } from "@withu/ui";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { CloseIcon, HomeIcon, LuggageIcon, SearchIcon } from "@/components/site/icons";
import { routes } from "@/components/site/nav";
import { useRouter } from "@/i18n/navigation";
import type { SearchCity } from "@/lib/catalog/types";
import { type DateRange, emptyRange, type IsoDate, isoToUtcDate } from "@/lib/search/calendar";
import { defaultGuests, type Guests } from "@/lib/search/guests";
import { type SearchState, searchHref } from "@/lib/search/query";
import { GuestsCounter } from "./guests-counter";
import { localeWithDigits, RangeCalendar } from "./range-calendar";

type Panel = "city" | "dates" | "guests" | null;
type Tab = "stays" | "experiences";

type Props = {
  cities: SearchCity[];
  className?: string;
  /** Choices to start from (the stays page passes the ones in its URL). */
  initial?: SearchState;
  /** Stays/experiences tabs above the bar (home). Without them the bar searches `kind`. */
  tabs?: boolean;
  /**
   * What a bar without tabs searches. "experiences" asks for one date instead of check-in and
   * check-out.
   */
  kind?: Tab;
  /** Search handled by the caller instead of a navigation (the results page keeps its filters). */
  onSearch?: (state: SearchState) => void;
  /**
   * "bar": the large bar (home hero, stays page). "pill": the site header's compact pill
   * («أي مكان | أي اسبوع | الضيوف» + a round search button) with the same popups; stays only.
   */
  variant?: "bar" | "pill";
};

/**
 * Hero search: stays/experiences tabs, then destination, check-in, check-out and guests with their
 * popups (city list, two-month range calendar, guest counters). Everything runs in the browser;
 * "Search" opens the stays (or experiences) page with the choices as query params.
 * The "pill" variant is the header's compact form of the same search.
 */
export function SearchBar({
  cities,
  className,
  initial,
  tabs: tabsProp = true,
  kind = "stays",
  onSearch,
  variant = "bar",
}: Props) {
  const pill = variant === "pill";
  const tabs = tabsProp && !pill;
  const t = useTranslations("web.search");
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  const [tab, setTab] = useState<Tab>(tabs ? "stays" : kind);
  // One date (the day of the experience) instead of a check-in / check-out range.
  const oneDate = !tabs && kind === "experiences";
  const [panel, setPanel] = useState<Panel>(null);
  const [city, setCity] = useState(initial?.city ?? "");
  const [dates, setDates] = useState<DateRange>(initial?.dates ?? emptyRange);
  const [guests, setGuests] = useState<Guests>(initial?.guests ?? defaultGuests);

  // Close on a click outside or on Escape.
  useEffect(() => {
    if (!panel) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setPanel(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPanel(null);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [panel]);

  const shortDate = useMemo(
    () => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }),
    [locale],
  );
  const longDate = useMemo(
    () =>
      new Intl.DateTimeFormat(localeWithDigits(locale), {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),
    [locale],
  );
  const fmt = (d: IsoDate | null) => (d ? shortDate.format(isoToUtcDate(d)) : null);

  const matches = useMemo(() => {
    const q = city.trim().toLocaleLowerCase(locale);
    return q ? cities.filter((c) => c.name.toLocaleLowerCase(locale).includes(q)) : cities;
  }, [cities, city, locale]);

  const guestsSummary = [
    t("guestsSummary", { count: guests.adults + guests.children }),
    guests.infants ? t("infantsSummary", { count: guests.infants }) : null,
    guests.pets ? t("petsSummary", { count: guests.pets }) : null,
  ]
    .filter(Boolean)
    .join(locale === "ar" ? "، " : ", ");
  const guestsChanged = (Object.keys(guests) as Array<keyof Guests>).some(
    (k) => guests[k] !== defaultGuests[k],
  );

  function pickDates(next: DateRange) {
    if (oneDate) {
      // The calendar picks ranges; here the clicked day is the one date.
      setDates({ start: next.end ?? next.start, end: null });
      setPanel("guests");
      return;
    }
    setDates(next);
    if (next.start && next.end) setPanel("guests");
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setPanel(null);
    if (onSearch && (!tabs || tab === "stays")) {
      onSearch({ city, dates, guests });
      return;
    }
    const path = tab === "stays" ? routes.stays : routes.experiences;
    router.push(searchHref(path, { city, dates, guests }));
  }

  const toggle = (next: Exclude<Panel, null>) => setPanel((p) => (p === next ? null : next));

  const cityList = (
    <ul id={`${id}-cities`} role="listbox" className="mt-3 flex flex-col gap-1">
      {matches.map((c) => (
        <li key={c.id} role="option" aria-selected={c.name === city}>
          <button
            type="button"
            onClick={() => {
              setCity(c.name);
              setPanel("dates");
            }}
            className="flex w-full items-center gap-3.5 rounded-lg p-1 text-start text-base font-bold hover:bg-accent"
          >
            <span className="relative size-[2.3125rem] shrink-0 overflow-hidden rounded-full bg-muted">
              {c.image ? (
                <Image
                  src={c.image}
                  alt=""
                  fill
                  sizes="(min-width: 1440px) 2.57vw, 37px"
                  className="absolute inset-0 size-full object-cover"
                />
              ) : null}
            </span>
            {c.name}
          </button>
        </li>
      ))}
      {matches.length === 0 ? (
        <li className="py-2 text-sm text-muted-foreground">{t("noCities")}</li>
      ) : null}
    </ul>
  );

  const datesPopup = (className: string) => (
    <Popup className={className} labelledBy={`${id}-dates-title`}>
      <PopupHeader
        id={`${id}-dates-title`}
        title={t(oneDate ? "dateTitle" : "datesTitle")}
        subtitle={t(oneDate ? "dateSubtitle" : "datesSubtitle")}
        closeLabel={t("close")}
        onClose={() => setPanel(null)}
      />
      <div className="mt-4 border-t border-border pt-4">
        <RangeCalendar value={dates} onChange={pickDates} />
      </div>
      <div className="mt-4 flex items-center justify-between gap-4 border-t border-border pt-4 text-sm">
        <p className="text-muted-foreground" aria-live="polite">
          {dates.start
            ? `${longDate.format(isoToUtcDate(dates.start))}${
                dates.end ? ` – ${longDate.format(isoToUtcDate(dates.end))}` : ""
              }`
            : null}
        </p>
        <button
          type="button"
          className="font-bold text-primary hover:underline disabled:opacity-40"
          disabled={!dates.start}
          onClick={() => setDates(emptyRange)}
        >
          {t(oneDate ? "clearDate" : "clearDates")}
        </button>
      </div>
    </Popup>
  );

  const guestsPopup = (className: string) => (
    <Popup className={className} labelledBy={`${id}-guests`}>
      <PopupHeader
        id={`${id}-guests`}
        title={t("guestsTitle")}
        closeLabel={t("close")}
        onClose={() => setPanel(null)}
      />
      <div className="mt-3 border-t border-border">
        <GuestsCounter value={guests} onChange={setGuests} />
      </div>
    </Popup>
  );

  if (pill) {
    const range = dates.start
      ? `${fmt(dates.start)}${dates.end ? ` – ${fmt(dates.end)}` : ""}`
      : null;
    return (
      <div ref={rootRef} className={cn("w-full", className)} data-header-search>
        <form
          role="search"
          aria-label={t("label")}
          onSubmit={submit}
          className="relative flex h-[3.3125rem] items-center rounded-full border border-border bg-card ps-2 pe-[0.4375rem] text-card-foreground shadow-sm"
        >
          <PillSegment
            name="city"
            label={t("destination")}
            value={city.trim() || null}
            placeholder={t("anywhere")}
            expanded={panel === "city"}
            onClick={() => toggle("city")}
          />
          <PillSegment
            name="dates"
            label={t("dates")}
            value={range}
            placeholder={t("anyWeek")}
            expanded={panel === "dates"}
            onClick={() => toggle("dates")}
          />
          <PillSegment
            name="guests"
            label={t("guests")}
            value={guestsChanged ? guestsSummary : null}
            placeholder={t("guests")}
            expanded={panel === "guests"}
            onClick={() => toggle("guests")}
            last
          />
          <button
            type="submit"
            aria-label={t("submit")}
            title={t("submit")}
            className="flex size-[2.375rem] shrink-0 items-center justify-center rounded-[0.625rem] bg-primary text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <SearchIcon className="size-[1.125rem]" strokeWidth={2.25} />
          </button>

          {panel === "city" ? (
            <Popup className="w-full md:w-[19.1875rem]" labelledBy={`${id}-city-title`}>
              <label
                id={`${id}-city-title`}
                htmlFor={`${id}-city`}
                className="text-sm font-bold text-muted-foreground"
              >
                {t("citiesTitle")}
              </label>
              <input
                id={`${id}-city`}
                name="city"
                autoComplete="off"
                autoFocus
                value={city}
                placeholder={t("destinationHint")}
                onChange={(e) => setCity(e.target.value)}
                role="combobox"
                aria-expanded
                aria-controls={`${id}-cities`}
                aria-autocomplete="list"
                className="mt-3 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              />
              {cityList}
            </Popup>
          ) : null}
          {panel === "dates" ? datesPopup("w-full md:start-auto md:end-0 md:w-[39.0625rem]") : null}
          {panel === "guests" ? guestsPopup("w-full md:start-auto md:end-0 md:w-[22.5rem]") : null}
        </form>
      </div>
    );
  }

  return (
    <div ref={rootRef} className={cn("w-full", className)}>
      {tabs ? (
        <div
          role="tablist"
          aria-label={t("tabsLabel")}
          className="tab-bar tab-bar-pill mb-3 flex gap-2.5"
        >
          {(["stays", "experiences"] as const).map((key) => {
            const Icon = key === "stays" ? HomeIcon : LuggageIcon;
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(key)}
                className={cn(
                  "flex h-[2.375rem] items-center gap-2 rounded-full border px-4 text-sm font-bold",
                  active
                    ? "border-card bg-card text-primary"
                    : "border-overlay-foreground/35 bg-scrim/45 text-overlay-foreground hover:bg-scrim/60",
                )}
              >
                <Icon className="size-[1.125rem] text-highlight" strokeWidth={1.75} />
                {t(key)}
              </button>
            );
          })}
        </div>
      ) : null}

      <form
        role="search"
        aria-label={t(oneDate ? "experiencesLabel" : "label")}
        onSubmit={submit}
        className={cn(
          "relative grid rounded-2xl bg-card p-2 text-card-foreground shadow-xl md:h-[4.125rem] md:items-center md:px-3.5",
          oneDate
            ? "md:grid-cols-[1.45fr_1.45fr_1.1fr_auto]"
            : "md:grid-cols-[1.45fr_1fr_1fr_1fr_auto]",
        )}
      >
        {/* Destination */}
        <Field divider>
          <label htmlFor={`${id}-city`} className="block text-sm font-bold">
            {t("destination")}
          </label>
          <input
            id={`${id}-city`}
            name="city"
            autoComplete="off"
            value={city}
            placeholder={t("destinationHint")}
            onChange={(e) => {
              setCity(e.target.value);
              setPanel("city");
            }}
            onFocus={() => setPanel("city")}
            aria-expanded={panel === "city"}
            aria-controls={`${id}-cities`}
            role="combobox"
            aria-autocomplete="list"
            className="mt-1 w-full bg-transparent text-[0.6875rem] text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {panel === "city" ? (
            <Popup className="w-full md:w-[19.1875rem]">
              <p className="text-sm font-bold text-muted-foreground">{t("citiesTitle")}</p>
              {cityList}
            </Popup>
          ) : null}
        </Field>

        {/* Dates: one popup for both fields, anchored to the far end of the bar */}
        <Field divider anchor={false}>
          <FieldButton
            label={t(oneDate ? "date" : "checkIn")}
            value={fmt(dates.start)}
            placeholder={t("datePlaceholder")}
            expanded={panel === "dates"}
            onClick={() => toggle("dates")}
          />
          {panel === "dates" ? datesPopup("w-full md:start-auto md:end-0 md:w-[39.0625rem]") : null}
        </Field>
        {oneDate ? null : (
          <Field divider>
            <FieldButton
              label={t("checkOut")}
              value={fmt(dates.end)}
              placeholder={t("datePlaceholder")}
              expanded={panel === "dates"}
              onClick={() => toggle("dates")}
            />
          </Field>
        )}

        {/* Guests */}
        <Field>
          <FieldButton
            label={t("guests")}
            value={guestsChanged ? guestsSummary : null}
            placeholder={t("guestsHint")}
            expanded={panel === "guests"}
            onClick={() => toggle("guests")}
          />
          {panel === "guests" ? guestsPopup("w-full md:end-0 md:start-auto md:w-[22.5rem]") : null}
        </Field>

        <Button
          type="submit"
          className="mt-2 h-12 gap-2.5 rounded-xl px-7 text-sm font-bold md:mt-0 md:h-[2.375rem] md:w-[8.1875rem] md:rounded-lg"
        >
          <SearchIcon className="size-5!" strokeWidth={2} />
          {t("submit")}
        </Button>
      </form>
    </div>
  );
}

/** One cell of the bar. From `md` up it anchors its popup; on phones popups span the bar. */
function Field({
  children,
  divider,
  anchor = true,
}: {
  children: ReactNode;
  divider?: boolean;
  /** Anchor the popup to this cell (from `md` up) rather than to the whole bar. */
  anchor?: boolean;
}) {
  return (
    <div
      className={cn(
        "min-w-0 px-3 py-2.5 md:px-5 md:py-0",
        anchor && "md:relative",
        divider && "border-b border-border md:border-e md:border-b-0",
      )}
    >
      {children}
    </div>
  );
}

function FieldButton({
  label,
  value,
  placeholder,
  expanded,
  onClick,
}: {
  label: string;
  value: string | null;
  placeholder: string;
  expanded: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      aria-haspopup="dialog"
      className="block w-full text-start focus-visible:outline-none"
    >
      <span className="block text-sm font-bold">{label}</span>
      <span
        className={cn(
          "mt-1 block truncate text-[0.6875rem]",
          value ? "font-medium text-foreground" : "text-muted-foreground",
        )}
      >
        {value ?? placeholder}
      </span>
    </button>
  );
}

/** One part of the header pill: the chosen value, or the short prompt («أي مكان»). */
function PillSegment({
  name,
  label,
  value,
  placeholder,
  expanded,
  onClick,
  last,
}: {
  name: "city" | "dates" | "guests";
  label: string;
  value: string | null;
  placeholder: string;
  expanded: boolean;
  onClick: () => void;
  last?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      aria-haspopup="dialog"
      data-pill={name}
      className={cn(
        "flex h-[2.4375rem] min-w-0 flex-1 items-center justify-center px-3 text-sm font-bold whitespace-nowrap focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:px-6",
        !last && "border-e border-border",
        expanded ? "text-primary" : "text-foreground hover:text-primary",
      )}
    >
      <span className="sr-only">{label}: </span>
      <span className="truncate">{value ?? placeholder}</span>
    </button>
  );
}

function Popup({
  children,
  className,
  labelledBy,
}: {
  children: ReactNode;
  className?: string;
  labelledBy?: string;
}) {
  return (
    <div
      role={labelledBy ? "dialog" : undefined}
      aria-labelledby={labelledBy}
      className={cn(
        "absolute start-0 top-full z-50 mt-3 rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-xl md:p-6",
        className,
      )}
    >
      {children}
    </div>
  );
}

function PopupHeader({
  id,
  title,
  subtitle,
  closeLabel,
  onClose,
}: {
  id: string;
  title: string;
  subtitle?: string;
  closeLabel: string;
  onClose: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h2 id={id} className="text-lg font-bold">
          {title}
        </h2>
        {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        title={closeLabel}
        className="flex size-[2.125rem] shrink-0 items-center justify-center rounded-lg bg-muted text-foreground transition-colors hover:bg-accent"
      >
        <CloseIcon className="size-4" />
      </button>
    </div>
  );
}
