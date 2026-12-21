import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  DeactivateDialog,
  DeactivateLink,
  PhoneDialog,
  SecurityCard,
} from "@/components/business/account-settings/security";
import {
  SettingsError,
  SettingsHeader,
  SettingsNoticeBanner,
} from "@/components/business/account-settings/settings-parts";
import {
  parseSecurityDialog,
  parseSettingsNotice,
  settingsRoutes,
} from "@/lib/business/account-settings";
import { getAccountProfile } from "@/lib/business/account-settings-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.accountSettings.security" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * Login and security (design business-account 00): the login phone with its OTP change dialog
 * (`?dialog=phone`) and the account deactivation (`?dialog=deactivate`). Guarded by the
 * business layout.
 */
export default async function BusinessSecurityPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const notice = parseSettingsNotice(query);
  const dialog = parseSecurityDialog(query);
  const result = await getAccountProfile(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-4">
      <SettingsHeader page="security" />
      {notice ? <SettingsNoticeBanner notice={notice} /> : null}
      {result.state === "ok" ? (
        <>
          <SecurityCard phone={result.profile.phone} />
          <DeactivateLink />
          {dialog === "phone" ? <PhoneDialog phone={result.profile.phone} /> : null}
          {dialog === "deactivate" ? <DeactivateDialog /> : null}
        </>
      ) : (
        <SettingsError retryHref={settingsRoutes.security} />
      )}
    </div>
  );
}
