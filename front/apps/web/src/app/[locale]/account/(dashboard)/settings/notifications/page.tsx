import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SettingsTitle } from "@/components/account/account-parts";
import { NotificationsInfo } from "@/components/business/account-settings/notifications";
import { accountRoutes } from "@/lib/account/routes";
import { getMyProfile } from "@/lib/account/data";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.userDashboard.nav" });
  return { title: t("notifications"), robots: { index: false } };
}

/**
 * "اشعارات" (design user-dashboard 12): where the account's messages go, as the design's
 * read-only text (the same page as the business one; no switches, the backend has no
 * notification preferences). The design's "Airbnb" reads "With U"; the phone is the user's, masked.
 */
export default async function MyNotificationsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const result = await getMyProfile(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-4">
      <SettingsTitle page="notifications" />
      <NotificationsInfo
        phone={result.state === "ok" ? result.profile.phone : null}
        securityHref={accountRoutes.security}
      />
    </div>
  );
}
