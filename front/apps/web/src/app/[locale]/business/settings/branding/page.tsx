import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BrandingForm } from "@/components/business/account-settings/branding-form";
import {
  SettingsError,
  SettingsHeader,
  SettingsNoticeBanner,
} from "@/components/business/account-settings/settings-parts";
import { parseSettingsNotice, settingsRoutes } from "@/lib/business/account-settings";
import { getAccountProfile } from "@/lib/business/account-settings-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.accountSettings.branding" });
  return { title: t("title"), robots: { index: false } };
}

/** Stamp and logo of the business (design business-account 02). */
export default async function BusinessBrandingPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const notice = parseSettingsNotice(await searchParams);
  const result = await getAccountProfile(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-4">
      <SettingsHeader page="branding" />
      {notice === "saved" ? <SettingsNoticeBanner notice={notice} /> : null}
      {result.state === "ok" ? (
        <BrandingForm
          // A new key after each save shows the saved images.
          key={`${result.profile.seal}|${result.profile.logo}`}
          current={{ seal: result.profile.seal, logo: result.profile.logo }}
        />
      ) : (
        <SettingsError retryHref={settingsRoutes.branding} />
      )}
    </div>
  );
}
