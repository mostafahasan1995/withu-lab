import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { NotificationsInfo } from "@/components/business/account-settings/notifications";
import { settingsRoutes } from "@/lib/business/account-settings";
import { SettingsHeader } from "@/components/business/account-settings/settings-parts";
import { getAccountProfile } from "@/lib/business/account-settings-data";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({
    locale,
    namespace: "web.business.accountSettings.notifications",
  });
  return { title: t("title"), robots: { index: false } };
}

/** Notifications (design business-account 03): where the account's messages go (read only). */
export default async function BusinessNotificationsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const result = await getAccountProfile(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-4">
      <SettingsHeader page="notifications" />
      <NotificationsInfo
        phone={result.state === "ok" ? result.profile.phone : null}
        securityHref={settingsRoutes.security}
      />
    </div>
  );
}
