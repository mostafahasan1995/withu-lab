import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MyNotice, SettingsTitle } from "@/components/account/account-parts";
import {
  EditProfileDialog,
  EditProfileLink,
  PersonalInfoView,
} from "@/components/account/personal-info";
import { SettingsError } from "@/components/business/account-settings/settings-parts";
import { getMyProfile } from "@/lib/account/data";
import { parsePersonalDialog, parseProfileNotice } from "@/lib/account/profile";
import { accountRoutes } from "@/lib/account/routes";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.userDashboard.nav" });
  return { title: t("personal"), robots: { index: false } };
}

/** "معلومات شخصية" (design user-dashboard personal info 00, edit dialog 01: `?dialog=edit`). */
export default async function PersonalInfoPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const notice = parseProfileNotice(query);
  const editing = parsePersonalDialog(query);
  const result = await getMyProfile(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-4">
      <SettingsTitle page="personal" actions={result.state === "ok" ? <EditProfileLink /> : null} />
      {notice === "saved" ? <MyNotice notice={notice} /> : null}
      {result.state === "ok" ? (
        <>
          <PersonalInfoView profile={result.profile} />
          {editing ? <EditProfileDialog profile={result.profile} /> : null}
        </>
      ) : (
        <SettingsError retryHref={accountRoutes.personal} />
      )}
    </div>
  );
}
