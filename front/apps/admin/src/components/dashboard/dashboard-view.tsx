import { useTranslations } from "next-intl";
import type { DashboardData } from "@/lib/dashboard/types";
import { LatestBookings } from "./latest-bookings";
import { OccupancyCard } from "./occupancy-card";
import { PerformanceCard } from "./performance-card";
import { FollowUps, QuickAccess } from "./side-panels";
import { StatCards } from "./stat-cards";

/** The admin dashboard page body. Wide column first: it sits at the start (right in Arabic). */
export function DashboardView({ data }: { data: DashboardData }) {
  const t = useTranslations("admin.dashboard");
  // grid-cols-1 = minmax(0, 1fr): a wide child (the bookings table) scrolls instead of widening the page.
  const twoColumns = "grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]";
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <header>
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t("title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>

      <StatCards stats={data.stats} />

      <div className={twoColumns}>
        <PerformanceCard performance={data.performance} />
        <OccupancyCard occupancy={data.occupancy} />
      </div>

      {/* Side by side only from 1440 px: narrower, the bookings table would scroll (QA A1). */}
      <div className="grid grid-cols-1 items-start gap-5 min-[90rem]:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <LatestBookings bookings={data.latestBookings} />
        <div className="flex flex-col gap-5">
          <FollowUps counts={data.followUps} />
          <QuickAccess />
        </div>
      </div>
    </div>
  );
}
