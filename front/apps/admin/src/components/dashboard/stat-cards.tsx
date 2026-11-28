import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import {
  BuildingIcon,
  CalendarIcon,
  ClockIcon,
  TrendDownIcon,
  TrendUpIcon,
  WalletIcon,
  type IconComponent,
} from "@/components/icons";
import { formatNumber, formatTrend } from "@/lib/dashboard/format";
import type { Stat, StatKey } from "@/lib/dashboard/types";
import { IconTile, tones, type Tone } from "./panel";

const cards: { key: StatKey; icon: IconComponent; tone: Tone; chip: Tone; currency?: true }[] = [
  { key: "totalBookings", icon: CalendarIcon, tone: "primary", chip: "success" },
  { key: "revenue", icon: WalletIcon, tone: "success", chip: "success", currency: true },
  // More pending items is not good news, so its chip uses the attention tone.
  { key: "pending", icon: ClockIcon, tone: "attention", chip: "attention" },
  { key: "activeUnits", icon: BuildingIcon, tone: "info", chip: "success" },
];

export function StatCards({ stats }: { stats: Record<StatKey, Stat> }) {
  const t = useTranslations("admin.dashboard");
  return (
    <section
      aria-label={t("stats.label")}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map(({ key, icon, tone, chip, currency }) => {
        const stat = stats[key];
        const Trend = stat.trend && stat.trend.value < 0 ? TrendDownIcon : TrendUpIcon;
        return (
          <article
            key={key}
            data-stat={key}
            className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-sm font-medium text-foreground">{t(`stats.${key}.title`)}</h3>
              <IconTile icon={icon} tone={tone} />
            </div>
            <p className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold tracking-tight text-foreground">
                {formatNumber(stat.value)}
              </span>
              {currency ? (
                <span className="text-xs font-medium text-muted-foreground">{t("currency")}</span>
              ) : null}
            </p>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">{t(`stats.${key}.hint`)}</p>
              {stat.trend ? (
                <span
                  dir="ltr"
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-bold",
                    tones[chip],
                  )}
                >
                  <Trend className="size-3.5" />
                  {formatTrend(stat.trend)}
                </span>
              ) : null}
            </div>
          </article>
        );
      })}
    </section>
  );
}
