import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { ListHeader, NoticeBanner } from "@/components/business/customers/list-parts";
import { primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import type { SettingsNotice } from "@/lib/business/account-settings";

/**
 * Pieces shared by the four account settings pages (design business-account): the title with
 * its breadcrumb, the note after a save, and the error state when the profile cannot be read.
 */

export type SettingsPage = "personal" | "security" | "location" | "branding" | "notifications";

export function SettingsHeader({ page }: { page: SettingsPage }) {
  const t = useTranslations("web.business.accountSettings");
  const title = t(`${page}.title`);
  return <ListHeader title={title} crumbs={[{ label: title }]} />;
}

export function SettingsNoticeBanner({ notice }: { notice: SettingsNotice }) {
  const t = useTranslations("web.business.accountSettings.notice");
  return <NoticeBanner notice={notice} failed={notice === "deactivate_failed"} text={t(notice)} />;
}

export function SettingsError({ retryHref }: { retryHref: string }) {
  const t = useTranslations("web.business.accountSettings.error");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t("title")}</p>
      <p className="text-sm text-muted-foreground">{t("body")}</p>
      <Link href={retryHref} className={cn(primaryLink, "mt-2")}>
        {t("retry")}
      </Link>
    </section>
  );
}

/** The white card of a settings page. */
export const settingsCard =
  "rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm lg:p-6";
