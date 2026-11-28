import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { tones, type Tone } from "@/components/business/panel";
import { money } from "@/lib/business/format";
import type { RentType, UnitState } from "@/lib/business/properties";

/** Link styles of the properties pages (same look as the rest of the business area). */
export const primaryLink =
  "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold whitespace-nowrap text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const outlineLink =
  "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium whitespace-nowrap text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const iconLink =
  "relative z-10 inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const stateTone: Record<UnitState, Tone> = {
  active: "success",
  wait: "attention",
  inactive: "info",
  refuse: "danger",
  draft: "primary",
};

/** Status of a unit, with "pending approval" for units an admin has not accepted yet. */
export function UnitStatePill({ state }: { state: UnitState }) {
  const t = useTranslations("web.business.properties.status");
  return (
    <span
      data-unit-state={state}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-bold",
        tones[stateTone[state]],
      )}
    >
      {t(state)}
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
    </span>
  );
}

/** `650 ر.س / ليلة`; "-" without a price. */
export function PriceText({ price, rent }: { price: number | null; rent: RentType | null }) {
  const t = useTranslations("web.business");
  if (price === null) return <>-</>;
  return (
    <>
      {money(price, t("currencyShort"))}{" "}
      <span className="text-xs font-normal text-muted-foreground">
        {rent === "hour" ? t("properties.perHour") : t("properties.perNight")}
      </span>
    </>
  );
}

/** Joins the parts that exist with " · ". */
export const joined = (parts: (string | null | undefined)[]) =>
  parts.filter((p): p is string => Boolean(p)).join(" · ");
