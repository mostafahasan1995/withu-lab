import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MyNotice, SettingsTitle } from "@/components/account/account-parts";
import {
  MyDeactivateDialog,
  MyPhoneDialog,
  PasswordDialog,
  SecurityCards,
} from "@/components/account/my-security";
import { SettingsError } from "@/components/business/account-settings/settings-parts";
import { getMyProfile } from "@/lib/account/data";
import { parseMySecurityDialog, parseProfileNotice } from "@/lib/account/profile";
import { accountRoutes } from "@/lib/account/routes";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.userDashboard.nav" });
  return { title: t("security"), robots: { index: false } };
}

/**
 * "تسجيل الدخول والامان" (design user-dashboard login & security 00-03): password
 * (`?dialog=password`), login phone with a code (`?dialog=phone`), deactivation
 * (`?dialog=deactivate`).
 */
export default async function MySecurityPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const notice = parseProfileNotice(query);
  const dialog = parseMySecurityDialog(query);
  const result = await getMyProfile(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-4">
      <SettingsTitle page="security" />
      {notice && notice !== "saved" ? <MyNotice notice={notice} /> : null}
      {result.state === "ok" ? (
        <>
          <SecurityCards
            phone={result.profile.phone}
            passwordUpdatedAt={result.profile.passwordUpdatedAt}
          />
          {dialog === "password" ? <PasswordDialog /> : null}
          {dialog === "phone" ? <MyPhoneDialog phone={result.profile.phone} /> : null}
          {dialog === "deactivate" ? <MyDeactivateDialog /> : null}
        </>
      ) : (
        <SettingsError retryHref={accountRoutes.security} />
      )}
    </div>
  );
}
