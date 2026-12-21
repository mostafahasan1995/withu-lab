import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MyNotice, SettingsTitle } from "@/components/account/account-parts";
import { LocationForm } from "@/components/business/account-settings/location-form";
import { SettingsError } from "@/components/business/account-settings/settings-parts";
import { saveMyLocationAction } from "@/lib/account/actions";
import { getMyProfile } from "@/lib/account/data";
import { parseProfileNotice } from "@/lib/account/profile";
import { accountRoutes } from "@/lib/account/routes";
import { addressValues } from "@/lib/business/account-settings";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.userDashboard.nav" });
  return { title: t("location"), robots: { index: false } };
}

/**
 * "معلومات الموقع" (design user-dashboard 11): the user's national address, with the business
 * page's form (src/components/business/account-settings/location-form.tsx) saving to the user's
 * own profile.
 */
export default async function MyLocationPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const notice = parseProfileNotice(await searchParams);
  const result = await getMyProfile(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-4">
      <SettingsTitle page="location" />
      {notice === "saved" ? <MyNotice notice={notice} /> : null}
      {result.state === "ok" ? (
        <LocationForm
          // A new key after each save draws the saved address again.
          key={JSON.stringify(result.profile.address)}
          initial={addressValues(result.profile.address)}
          save={saveMyLocationAction}
        />
      ) : (
        <SettingsError retryHref={accountRoutes.location} />
      )}
    </div>
  );
}
