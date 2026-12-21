import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ListHeader, NoticeBanner } from "@/components/business/customers/list-parts";
import type { ProfileNotice } from "@/lib/account/profile";

/** Pieces shared by the user's settings pages: the title with its breadcrumb, and the notes. */

export type MySettingsPage = "personal" | "security" | "location" | "notifications";

export function SettingsTitle({ page, actions }: { page: MySettingsPage; actions?: ReactNode }) {
  const t = useTranslations("web.userDashboard.nav");
  const title = t(page);
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <ListHeader title={title} crumbs={[{ label: title }]} />
      {actions}
    </div>
  );
}

export function MyNotice({ notice }: { notice: ProfileNotice }) {
  const t = useTranslations("web.userDashboard.notice");
  return <NoticeBanner notice={notice} failed={notice === "deactivate_failed"} text={t(notice)} />;
}
