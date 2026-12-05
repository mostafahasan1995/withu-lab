import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LocationForm } from "@/components/business/account-settings/location-form";
import {
  SettingsError,
  SettingsHeader,
  SettingsNoticeBanner,
} from "@/components/business/account-settings/settings-parts";
import {
  addressValues,
  parseSettingsNotice,
  settingsRoutes,
} from "@/lib/business/account-settings";
import { getAccountProfile } from "@/lib/business/account-settings-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.accountSettings.location" });
  return { title: t("title"), robots: { index: false } };
}

/** Site info (design business-account 01): the national address of the business. */
export default async function BusinessLocationPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const notice = parseSettingsNotice(await searchParams);
  const result = await getAccountProfile(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-4">
      <SettingsHeader page="location" />
      {notice === "saved" ? <SettingsNoticeBanner notice={notice} /> : null}
      {result.state === "ok" ? (
        <LocationForm
          // A new key after each save draws the saved address again.
          key={JSON.stringify(result.profile.address)}
          initial={addressValues(result.profile.address)}
        />
      ) : (
        <SettingsError retryHref={settingsRoutes.location} />
      )}
    </div>
  );
}
