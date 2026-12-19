import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SettingsTitle } from "@/components/account/account-parts";
import { MyNotifications, MyNotificationsError } from "@/components/account/my-notifications";
import { getMyNotifications } from "@/lib/account/notifications";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.userDashboard.nav" });
  return { title: t("notifications"), robots: { index: false } };
}

/**
 * "اشعارات" (design A11): the user's notifications inbox — the unread count, "تعليم الكل كمقروء",
 * per-row read on click, and bulk delete of the checked rows. Reads use the signed-in user's token,
 * so only this user's own notifications are shown; a failing backend shows the error state.
 */
export default async function MyNotificationsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const result = await getMyNotifications(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-4">
      <SettingsTitle page="notifications" />
      {result.state === "ok" ? <MyNotifications initial={result.rows} /> : <MyNotificationsError />}
    </div>
  );
}
