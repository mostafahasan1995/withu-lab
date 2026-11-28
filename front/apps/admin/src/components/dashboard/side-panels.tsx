import { useTranslations } from "next-intl";
import {
  ArrowEndIcon,
  BuildingIcon,
  ChartBarsIcon,
  ClockIcon,
  PlusIcon,
  UsersIcon,
  WalletIcon,
  type IconComponent,
} from "@/components/icons";
import { routes } from "@/components/shell/nav";
import { Link } from "@/i18n/navigation";
import type { FollowUps as FollowUpCounts } from "@/lib/dashboard/types";
import { IconTile, Panel, PanelHeader, tones, type Tone } from "./panel";

const followUpItems: {
  key: keyof FollowUpCounts;
  icon: IconComponent;
  tone: Tone;
  href: string;
}[] = [
  { key: "bookingRequests", icon: ClockIcon, tone: "attention", href: routes.bookings },
  { key: "payments", icon: WalletIcon, tone: "primary", href: routes.payments },
  { key: "units", icon: BuildingIcon, tone: "success", href: routes.properties },
];

/** "Needs follow-up": one row per kind of waiting work; kinds with nothing waiting are hidden. */
export function FollowUps({ counts }: { counts: FollowUpCounts }) {
  const t = useTranslations("admin.dashboard.followUps");
  const items = followUpItems.filter((item) => counts[item.key] > 0);
  return (
    <Panel aria-labelledby="follow-ups-title" className="flex flex-col gap-5">
      <PanelHeader
        id="follow-ups-title"
        title={t("title")}
        subtitle={t("subtitle")}
        action={
          <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-bold ${tones.attention}`}>
            {t("tasks", { count: items.length })}
          </span>
        }
      />
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.key} data-follow-up={item.key}>
            <Link
              href={item.href}
              className="flex items-center gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-accent"
            >
              <IconTile icon={item.icon} tone={item.tone} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-bold text-foreground">
                  {t(`${item.key}.title`, { count: counts[item.key] })}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {t(`${item.key}.hint`)}
                </span>
              </span>
              <ArrowEndIcon className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const quickItems: { key: string; icon: IconComponent; href: string }[] = [
  { key: "walkIn", icon: PlusIcon, href: routes.bookings },
  { key: "units", icon: BuildingIcon, href: routes.properties },
  { key: "statement", icon: ChartBarsIcon, href: routes.statements },
  { key: "team", icon: UsersIcon, href: routes.employees },
];

/** "Quick access": the four most used actions. */
export function QuickAccess() {
  const t = useTranslations("admin.dashboard.quick");
  return (
    <Panel aria-labelledby="quick-title" className="flex flex-col gap-5">
      <PanelHeader id="quick-title" title={t("title")} subtitle={t("subtitle")} />
      <ul className="grid grid-cols-2 gap-3">
        {quickItems.map(({ key, icon: Icon, href }) => (
          <li key={key}>
            <Link
              href={href}
              className="flex h-12 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm font-bold text-foreground transition-colors hover:bg-accent"
            >
              <Icon className="size-5 shrink-0 text-primary" />
              <span className="truncate">{t(key)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
