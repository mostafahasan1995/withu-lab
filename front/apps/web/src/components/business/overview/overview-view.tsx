import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import {
  ArrowEndIcon,
  BuildingIcon,
  CalendarIcon,
  CheckInIcon,
  ClockIcon,
  HomeIcon,
  WalletIcon,
  type IconComponent,
} from "@/components/business/icons";
import {
  Avatar,
  IconTile,
  Panel,
  PanelHeader,
  SampleBadge,
  StatusPill,
  type Tone,
} from "@/components/business/panel";
import { Link } from "@/i18n/navigation";
import { formatDay, formatNumber, money } from "@/lib/business/format";
import { bookingsHref, noFilters } from "@/lib/business/query";
import { businessRoutes } from "@/lib/business/routes";
import type { BookingRow, OverviewData, StatKey } from "@/lib/business/types";

const cards: { key: StatKey; icon: IconComponent; tone: Tone; currency?: true; flip?: true }[] = [
  { key: "totalBookings", icon: CalendarIcon, tone: "primary" },
  { key: "upcoming", icon: CheckInIcon, tone: "attention", flip: true },
  { key: "revenue", icon: WalletIcon, tone: "success", currency: true },
  { key: "activeUnits", icon: BuildingIcon, tone: "info" },
];

export function StatCards({
  stats,
  sources,
}: {
  stats: Record<StatKey, number>;
  sources: Partial<Record<StatKey, "api" | "mock">>;
}) {
  const t = useTranslations("web.business");
  return (
    <section
      aria-label={t("overview.stats.label")}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map(({ key, icon, tone, currency, flip }) => (
        <article
          key={key}
          data-stat={key}
          data-source={sources[key]}
          className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm"
        >
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-sm font-medium text-foreground">
              {t(`overview.stats.${key}.title`)}
            </h3>
            <IconTile icon={icon} tone={tone} flipInRtl={flip} />
          </div>
          <p className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold tracking-tight text-foreground">
              {formatNumber(stats[key])}
            </span>
            {currency ? (
              <span className="text-xs font-medium text-muted-foreground">{t("currency")}</span>
            ) : null}
          </p>
          <p className="text-xs text-muted-foreground">{t(`overview.stats.${key}.hint`)}</p>
        </article>
      ))}
    </section>
  );
}

/** "Recent bookings": the latest few; each opens its details on the bookings page. */
export function RecentBookings({ rows, sample }: { rows: BookingRow[]; sample: boolean }) {
  const t = useTranslations("web.business");
  const open = (b: BookingRow) => bookingsHref(noFilters, { booking: b.id });

  return (
    <Panel
      aria-labelledby="recent-title"
      data-source={sample ? "mock" : "api"}
      className="flex flex-col gap-4 px-0 pb-2 lg:px-0 lg:pb-2"
    >
      <div className="px-5 lg:px-6">
        <PanelHeader
          id="recent-title"
          title={t("overview.recent.title")}
          subtitle={t("overview.recent.subtitle")}
          action={
            <span className="flex shrink-0 items-center gap-3">
              {sample ? <SampleBadge /> : null}
              <Link
                href={bookingsHref(noFilters)}
                className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline"
              >
                {t("overview.recent.viewAll")}
                <ArrowEndIcon className="size-4 rtl:rotate-180" />
              </Link>
            </span>
          }
        />
      </div>
      {rows.length === 0 ? (
        <div data-state="empty" className="flex flex-col items-center gap-2 px-6 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-lg bg-accent text-primary">
            <CalendarIcon className="size-6" />
          </span>
          <p className="font-bold text-foreground">{t("overview.recent.emptyTitle")}</p>
          <p className="text-sm text-muted-foreground">{t("overview.recent.emptyBody")}</p>
        </div>
      ) : (
        <ul className="flex flex-col border-t border-border">
          {rows.map((b) => (
            <li key={b.id} data-booking={b.id} className="border-b border-border last:border-b-0">
              <Link
                href={open(b)}
                aria-label={t("overview.recent.view", { code: b.code })}
                className="flex items-center gap-3 px-5 py-4 transition-colors hover:bg-muted lg:px-6"
              >
                <Avatar name={b.guest} />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate text-sm font-bold text-foreground">{b.guest}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {b.unit} · {formatDay(b.checkIn)}
                  </span>
                  <span className="text-[0.6875rem] text-muted-foreground" dir="ltr">
                    {b.code}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-sm font-bold text-foreground">
                    {money(b.amount, t("currencyShort"))}
                  </span>
                  <StatusPill status={b.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** "Quick links": straight to filtered booking lists and back to the public site. */
export function QuickLinks({ today }: { today: string }) {
  const t = useTranslations("web.business.overview.quick");
  const items: { key: string; icon: IconComponent; href: string; flip?: true }[] = [
    { key: "allBookings", icon: CalendarIcon, href: bookingsHref(noFilters) },
    { key: "pending", icon: ClockIcon, href: bookingsHref({ ...noFilters, status: "pending" }) },
    {
      key: "upcoming",
      icon: CheckInIcon,
      href: bookingsHref({ ...noFilters, status: "accept", from: today }),
      flip: true,
    },
    { key: "site", icon: HomeIcon, href: "/" },
  ];
  return (
    <Panel aria-labelledby="quick-title" className="flex flex-col gap-5">
      <PanelHeader id="quick-title" title={t("title")} subtitle={t("subtitle")} />
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1">
        {items.map(({ key, icon: Icon, href, flip }) => (
          <li key={key}>
            <Link
              href={href}
              data-quick={key}
              className="flex h-12 items-center gap-3 rounded-lg border border-border px-3 text-sm font-bold text-foreground transition-colors hover:bg-accent"
            >
              <Icon className={cn("size-5 shrink-0 text-primary", flip && "rtl:-scale-x-100")} />
              <span className="flex-1 truncate">{t(key)}</span>
              <ArrowEndIcon className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** The backend failed: say so and offer the page again. */
export function OverviewError() {
  const t = useTranslations("web.business.overview.error");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t("title")}</p>
      <p className="text-sm text-muted-foreground">{t("body")}</p>
      <Link
        href={businessRoutes.overview}
        className="mt-2 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"
      >
        {t("retry")}
      </Link>
    </section>
  );
}

/** Body of the business overview page. */
export function OverviewView({ data, today }: { data: OverviewData; today: string }) {
  const t = useTranslations("web.business");
  const sample = data.state === "ok" && data.sources.recent === "mock";
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">
          {t("overview.title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("overview.subtitle")}</p>
      </header>

      {data.state === "error" ? (
        <OverviewError />
      ) : (
        <>
          {sample ? (
            <p
              data-sample-note="true"
              className="flex items-center gap-3 rounded-lg border border-highlight/40 bg-highlight/10 px-4 py-3 text-sm text-foreground"
            >
              <SampleBadge />
              <span>{t("sampleNote")}</span>
            </p>
          ) : null}
          <StatCards stats={data.stats} sources={data.sources} />
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <RecentBookings rows={data.recent} sample={sample} />
            <QuickLinks today={today} />
          </div>
        </>
      )}
    </div>
  );
}
