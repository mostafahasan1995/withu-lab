"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { BuildingIcon, PencilIcon } from "@/components/business/icons";
import { ChevronDownIcon, DotsIcon } from "@/components/business/bookings/booking-icons";
import { Link } from "@/i18n/navigation";
import { money } from "@/lib/business/format";
import { editPricesHref, type PriceProperty, type PriceUnit } from "@/lib/business/prices";
import { editPropertyHref, propertyHref } from "@/lib/business/properties";
import { LayersIcon } from "./price-icons";

const iconBox = "flex shrink-0 items-center justify-center rounded-lg bg-accent text-primary";
const squareButton =
  "flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const itemClass =
  "flex w-full items-center gap-3 rounded-md px-3 py-2 text-start text-sm text-foreground hover:bg-accent focus-visible:bg-accent focus-visible:outline-none";

/** "Displayed" (a unit is shown to guests) or "not displayed", from the units' status. */
export function DisplayBadge({ displayed }: { displayed: boolean }) {
  const t = useTranslations("web.business.prices.card");
  return (
    <span
      data-displayed={displayed ? "true" : "false"}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-bold",
        displayed ? "bg-success/10 text-success" : "bg-muted text-muted-foreground",
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {t(displayed ? "displayed" : "hidden")}
    </span>
  );
}

/** The ⋮ menu of a property card: its page and its edit form. */
function PropertyMenu({ id, name }: { id: string; name: string }) {
  const t = useTranslations("web.business.prices.menu");
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === "Escape"
          : !root.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t("label", { name })}
        onClick={() => setOpen((v) => !v)}
        className={squareButton}
      >
        <DotsIcon className="size-5" />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute end-0 top-full z-20 mt-1 flex w-44 flex-col gap-0.5 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
        >
          <Link role="menuitem" href={propertyHref(id)} className={itemClass}>
            <BuildingIcon className="size-4" />
            {t("view")}
          </Link>
          <Link role="menuitem" href={editPropertyHref(id)} className={itemClass}>
            <PencilIcon className="size-4" />
            {t("edit")}
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function Line({ label, value, data }: { label: string; value: string; data?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-bold text-foreground" dir="ltr" data-price-line={data}>
        {value}
      </dd>
    </div>
  );
}

/** One unit's prices inside an expanded property (design 01) and its "edit prices" link. */
function UnitPriceCard({ unit }: { unit: PriceUnit }) {
  const t = useTranslations("web.business.prices.card");
  const currency = useTranslations("web.business")("currency");
  const percent = (value: number | null) => (value === null ? "-" : `${value}%`);
  return (
    <li
      data-price-unit={unit.id}
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex items-center gap-3">
        <span className={cn(iconBox, "size-9")}>
          <BuildingIcon className="size-4" />
        </span>
        <h4 className="min-w-0 truncate text-sm font-bold text-primary">{unit.title}</h4>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-xs text-muted-foreground">{t("priceList")}</p>
        <dl className="flex flex-col gap-2">
          {unit.dayPrice !== null || unit.hourPrice === null ? (
            <Line label={t("perDay")} value={money(unit.dayPrice, currency)} data="day" />
          ) : null}
          {unit.hourPrice !== null ? (
            <Line label={t("perHour")} value={money(unit.hourPrice, currency)} data="hour" />
          ) : null}
          {/* Only a unit with a 7-day long-stay promotion has this line (QA B10). */}
          {unit.weekPercent !== null ? (
            <Line label={t("week")} value={percent(unit.weekPercent)} data="week" />
          ) : null}
        </dl>
      </div>
      <div className="flex flex-col gap-2 border-t border-border pt-3">
        <p className="text-xs text-muted-foreground">{t("deposit")}</p>
        <dl>
          <Line label={t("depositPercent")} value={percent(unit.deposit)} data="deposit" />
        </dl>
      </div>
      <Link
        href={editPricesHref(unit.id)}
        aria-label={t("edit", { name: unit.title })}
        data-edit-prices={unit.id}
        className="flex size-9 items-center justify-center rounded-lg border border-border text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <PencilIcon className="size-4" />
      </Link>
    </li>
  );
}

/** A property of the price list: name, units count, shown or not, menu, and its units (expand). */
export function PropertyPriceCard({ property }: { property: PriceProperty }) {
  const t = useTranslations("web.business.prices.card");
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <li data-price-property={property.id} data-expanded={open ? "true" : undefined}>
      <article
        aria-labelledby={`price-property-${property.id}`}
        className="overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-sm"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
          <span className={cn(iconBox, "size-10")}>
            <BuildingIcon className="size-5" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h3
              id={`price-property-${property.id}`}
              className="text-base font-bold text-foreground"
            >
              {property.name}
            </h3>
            <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <LayersIcon className="size-3.5" />
              {t("units", { count: property.units.length })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <DisplayBadge displayed={property.displayed} />
            <PropertyMenu id={property.id} name={property.name} />
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panelId}
              aria-label={t(open ? "collapse" : "expand", { name: property.name })}
              onClick={() => setOpen((v) => !v)}
              className="flex size-9 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronDownIcon className={cn("size-4", open && "rotate-180")} />
            </button>
          </div>
        </div>
        <div id={panelId} hidden={!open} className="border-t border-border p-4 sm:p-5">
          {property.units.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noUnits")}</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {property.units.map((unit) => (
                <UnitPriceCard key={unit.id} unit={unit} />
              ))}
            </ul>
          )}
        </div>
      </article>
    </li>
  );
}
