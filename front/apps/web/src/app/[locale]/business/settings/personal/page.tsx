import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  PersonalEditDialog,
  PersonalInfo,
} from "@/components/business/account-settings/personal-info";
import {
  SettingsError,
  SettingsHeader,
  SettingsNoticeBanner,
} from "@/components/business/account-settings/settings-parts";
import {
  parsePersonalDialog,
  parseSettingsNotice,
  settingsRoutes,
} from "@/lib/business/account-settings";
import { getAccountProfile } from "@/lib/business/account-settings-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.accountSettings.personal" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * Personal information (design business-account "معلومات شخصية"): the read view of the owner's
 * profile with the "تعديل المعلومات" edit modal (`?dialog=edit`). Guarded by the business layout.
 */
export default async function BusinessPersonalPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const notice = parseSettingsNotice(query);
  const dialog = parsePersonalDialog(query);
  const result = await getAccountProfile(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-4">
      <SettingsHeader page="personal" />
      {notice === "saved" ? <SettingsNoticeBanner notice={notice} /> : null}
      {result.state === "ok" ? (
        <>
          <PersonalInfo profile={result.profile} />
          {dialog === "edit" ? <PersonalEditDialog profile={result.profile} /> : null}
        </>
      ) : (
        <SettingsError retryHref={settingsRoutes.personal} />
      )}
    </div>
  );
}
