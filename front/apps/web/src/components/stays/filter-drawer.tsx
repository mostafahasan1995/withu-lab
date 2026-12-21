"use client";

import { Button, cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { CheckIcon, CloseIcon, MinusIcon, PlusIcon, SearchIcon } from "@/components/site/icons";
import type { FilterOption, StayFilterOptions } from "@/lib/catalog/types";
import {
  bookingKinds,
  clearPanel,
  type FacilityGroup,
  facilityGroups,
  type Furnishing,
  furnishings,
  PRICE_MAX,
  ROOM_MAX,
  roomKinds,
  type StayFilters,
} from "@/lib/stays/filters";

type Props = {
  filters: StayFilters;
  options: StayFilterOptions;
  onClose: () => void;
  onApply: (filters: StayFilters) => void;
};

const PRICE_STEP = 10;

const chip =
  "h-9 rounded-lg border px-3 text-xs font-bold transition-colors duration-(--duration-fast)";
const chipOn = "border-primary/50 bg-accent-strong/70 text-primary";
const chipOff = "border-border bg-card text-muted-foreground hover:border-border-strong";
const stepButton =
  "flex size-[1.875rem] items-center justify-center rounded-lg border border-border bg-card text-primary transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-50";

/**
 * "Filter results" side panel: property type, price range, room counters, amenity groups,
 * booking options and furnishing. Edits a draft; "Show results" applies it (one navigation).
 * Opens from the inline-end edge (left in Arabic) as in the design. Mounted only while open, so
 * every opening starts a fresh draft from the applied filters.
 */
export function FilterDrawer({ filters, options, onClose, onApply }: Props) {
  const t = useTranslations("web.stays.filters");
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(filters);

  // Escape closes; the page behind does not scroll; focus moves into the panel.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [onClose]);

  const set = (patch: Partial<StayFilters>) => setDraft((d) => ({ ...d, ...patch }));
  const toggleFacility = (group: FacilityGroup, value: string) =>
    setDraft((d) => {
      const list = d.facilities[group];
      const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
      return { ...d, facilities: { ...d.facilities, [group]: next } };
    });

  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label={t("close")}
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-scrim/30 backdrop-blur-[6px]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        className="absolute inset-y-0 end-0 flex w-full max-w-[30.25rem] flex-col bg-card text-card-foreground shadow-xl focus:outline-none"
      >
        <header className="flex items-start justify-between gap-4 border-b border-border px-6 pt-7 pb-6">
          <div>
            <h2 id={`${id}-title`} className="text-[1.375rem] font-bold">
              {t("title")}
            </h2>
            <p className="mt-1.5 text-xs text-muted-foreground">{t("subtitle")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            title={t("close")}
            className="flex size-[2.125rem] shrink-0 items-center justify-center rounded-lg bg-muted text-foreground transition-colors hover:bg-accent"
          >
            <CloseIcon className="size-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 pb-8">
          {options.types.length ? (
            <Section title={t("type")}>
              <div className="flex flex-wrap gap-2">
                {[{ id: "", label: t("anyType") }, ...options.types].map((o) => {
                  const on = (draft.type ?? "") === o.id;
                  return (
                    <button
                      key={o.id || "any"}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set({ type: o.id || null })}
                      className={cn(
                        chip,
                        "min-w-20 flex-1 basis-[calc(20%-0.5rem)] whitespace-nowrap",
                        on ? chipOn : chipOff,
                      )}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </Section>
          ) : null}

          <Section
            title={
              <>
                {t("price")}{" "}
                <span className="font-normal text-muted-foreground">{t("priceNote")}</span>
              </>
            }
          >
            <PriceRange
              min={draft.minPrice ?? 0}
              max={draft.maxPrice ?? PRICE_MAX}
              onChange={(lo, hi) =>
                set({ minPrice: lo > 0 ? lo : null, maxPrice: hi < PRICE_MAX ? hi : null })
              }
            />
          </Section>

          <Section title={t("basics")}>
            <ul className="-mt-2 divide-y divide-border">
              {roomKinds.map((kind) => {
                const label = t(`rooms.${kind}`);
                const value = draft.rooms[kind];
                const change = (delta: number) =>
                  set({
                    rooms: {
                      ...draft.rooms,
                      [kind]: Math.min(ROOM_MAX, Math.max(0, value + delta)),
                    },
                  });
                return (
                  <li key={kind} className="flex items-center justify-between gap-4 py-3.5">
                    <span id={`${id}-${kind}`} className="text-sm font-bold">
                      {label}
                    </span>
                    <div
                      role="group"
                      aria-labelledby={`${id}-${kind}`}
                      className="flex items-center gap-2.5"
                    >
                      <button
                        type="button"
                        className={stepButton}
                        aria-label={t("decrease", { label })}
                        disabled={value <= 0}
                        onClick={() => change(-1)}
                      >
                        <MinusIcon className="size-4" strokeWidth={1.75} />
                      </button>
                      <output aria-live="polite" className="min-w-9 text-center text-sm font-bold">
                        {value > 0 ? `${value}+` : t("any")}
                      </output>
                      <button
                        type="button"
                        className={stepButton}
                        aria-label={t("increase", { label })}
                        disabled={value >= ROOM_MAX}
                        onClick={() => change(1)}
                      >
                        <PlusIcon className="size-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>

          {facilityGroups.map((group, i) =>
            options[group].length ? (
              <Section key={group} title={t(group)} divider={i === 0}>
                <CheckList
                  options={options[group]}
                  selected={draft.facilities[group]}
                  onToggle={(value) => toggleFacility(group, value)}
                />
              </Section>
            ) : null,
          )}

          <Section title={t("booking")}>
            <ul className="flex flex-col gap-4">
              {bookingKinds.map((kind) => {
                const on = draft.booking.includes(kind);
                const only = on && draft.booking.length === 1;
                return (
                  <li key={kind} className="flex items-center justify-between gap-4">
                    <div>
                      <p id={`${id}-${kind}`} className="text-base">
                        {t(kind)}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{t(`${kind}Hint`)}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-labelledby={`${id}-${kind}`}
                      // At least one option stays on; none would hide every stay.
                      disabled={only}
                      onClick={() =>
                        set({
                          booking: on
                            ? draft.booking.filter((b) => b !== kind)
                            : bookingKinds.filter((b) => b === kind || draft.booking.includes(b)),
                        })
                      }
                      className={cn(
                        "relative h-7 w-[3.25rem] shrink-0 rounded-full border-2 transition-colors duration-(--duration-fast) disabled:cursor-not-allowed",
                        on ? "border-success bg-success" : "border-input bg-muted",
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-0.5 size-5 rounded-full bg-card shadow-sm transition-[inset-inline-start] duration-(--duration-fast)",
                          on ? "start-[1.625rem]" : "start-0.5",
                        )}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section title={t("furnishing")}>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              {furnishings.map((f: Furnishing) => {
                const on = draft.furnishing === f;
                return (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set({ furnishing: on ? null : f })}
                    className={cn(chip, on ? chipOn : chipOff)}
                  >
                    {t(f)}
                  </button>
                );
              })}
            </div>
          </Section>
        </div>

        <footer className="flex gap-3 border-t border-border px-6 py-4">
          <Button
            type="button"
            className="h-[3.25rem] flex-1 gap-2.5 rounded-xl text-base font-bold"
            onClick={() => onApply({ ...draft, page: 1 })}
          >
            <SearchIcon className="size-5!" strokeWidth={2} />
            {t("apply")}
          </Button>
          <button
            type="button"
            onClick={() => setDraft(clearPanel(draft))}
            className="h-[3.25rem] rounded-xl bg-accent px-4 text-sm font-bold text-primary transition-colors hover:bg-accent-strong"
          >
            {t("clear")}
          </button>
        </footer>
      </div>
    </div>
  );
}

function Section({
  title,
  children,
  divider = true,
}: {
  title: ReactNode;
  children: ReactNode;
  divider?: boolean;
}) {
  return (
    <section className={cn("pt-7", divider && "mt-1 border-t border-border first:border-t-0")}>
      <h3 className="mb-4 text-sm font-bold">{title}</h3>
      {children}
    </section>
  );
}

function CheckList({
  options,
  selected,
  onToggle,
}: {
  options: FilterOption[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-3">
      {options.map((o) => {
        const on = selected.includes(o.id);
        return (
          <li key={o.id}>
            <label className="flex cursor-pointer items-center gap-3 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={on}
                onChange={() => onToggle(o.id)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-md border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring",
                  on
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card",
                )}
              >
                {on ? <CheckIcon className="size-4" strokeWidth={2.5} /> : null}
              </span>
              <span className={on ? "text-foreground" : undefined}>{o.label}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Two-thumb price slider over two number inputs. The filled part of the track is placed with
 * CSS variables set through the DOM (the CSP blocks `style` attributes).
 */
function PriceRange({
  min,
  max,
  onChange,
}: {
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
}) {
  const t = useTranslations("web.stays.filters");
  const id = useId();
  const fill = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    fill.current?.style.setProperty("--lo", `${(min / PRICE_MAX) * 100}%`);
    fill.current?.style.setProperty("--hi", `${100 - (max / PRICE_MAX) * 100}%`);
  }, [min, max]);

  const clamp = (n: number) => Math.min(PRICE_MAX, Math.max(0, Number.isFinite(n) ? n : 0));
  const thumb =
    "pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-8 [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-border [&::-moz-range-thumb]:bg-card [&::-moz-range-thumb]:shadow-sm [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-8 [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-border [&::-webkit-slider-thumb]:bg-card [&::-webkit-slider-thumb]:shadow-sm";

  return (
    <div>
      <div className="relative h-8">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-accent-strong/70" />
        <div
          ref={fill}
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary start-(--lo) end-(--hi)"
        />
        <input
          type="range"
          min={0}
          max={PRICE_MAX}
          step={PRICE_STEP}
          value={min}
          aria-label={t("minAria")}
          onChange={(e) => onChange(Math.min(clamp(Number(e.target.value)), max - PRICE_STEP), max)}
          className={thumb}
        />
        <input
          type="range"
          min={0}
          max={PRICE_MAX}
          step={PRICE_STEP}
          value={max}
          aria-label={t("maxAria")}
          onChange={(e) => onChange(min, Math.max(clamp(Number(e.target.value)), min + PRICE_STEP))}
          className={thumb}
        />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {(
          [
            ["min", min, (n: number) => onChange(Math.min(clamp(n), max), max)],
            ["max", max, (n: number) => onChange(min, Math.max(clamp(n), min))],
          ] as const
        ).map(([key, value, update]) => (
          <div key={key}>
            <label htmlFor={`${id}-${key}`} className="mb-1.5 block text-xs">
              {t(key)}
            </label>
            <div className="flex h-[2.625rem] items-center gap-1 rounded-xl border border-border bg-card px-4 text-sm font-bold focus-within:border-ring">
              <span>SAR</span>
              <input
                id={`${id}-${key}`}
                inputMode="numeric"
                value={value}
                onChange={(e) => update(Number(e.target.value.replace(/\D/g, "")))}
                className="w-full min-w-0 bg-transparent text-start focus:outline-none"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
