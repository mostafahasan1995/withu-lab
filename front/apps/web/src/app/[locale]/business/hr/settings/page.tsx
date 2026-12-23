import { isLocale } from "@withu/i18n";
import { cn } from "@withu/ui";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { HrPageHeader } from "@/components/business/hr/employees-list";
import { HrSettingsForm } from "@/components/business/hr/hr-settings-form";
import { tones } from "@/components/business/panel";
import { primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { parseHrSettingsNotice } from "@/lib/business/hr-settings";
import { getHrSettings } from "@/lib/business/hr-settings-data";
import type { SearchParams } from "@/lib/business/query";
import { hrRoutes } from "@/lib/business/routes";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.hr.settings" });
  return { title: t("meta"), robots: { index: false } };
}

/**
 * HR settings of the owner (design hr-settings): overtime and delay ranges (a percent of the
 * salary per range of minutes) and the settings files, saved together. Guarded by the business
 * layout.
 */
export default async function BusinessHrSettingsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const notice = parseHrSettingsNotice(await searchParams);
  const t = await getTranslations("web.business.hr.settings");
  const settings = await getHrSettings(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <HrPageHeader title={t("title")} />
      {notice ? (
        <p
          role={notice === "saved" ? "status" : "alert"}
          data-notice={notice}
          className={cn(
            "rounded-xl px-4 py-3 text-sm font-medium",
            notice === "saved" ? tones.success : tones.danger,
          )}
        >
          {t(`notice.${notice}`)}
        </p>
      ) : null}
      {settings.state === "error" ? (
        <section
          role="alert"
          data-state="error"
          className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
        >
          <p className="font-bold text-destructive">{t("error.title")}</p>
          <p className="text-sm text-muted-foreground">{t("error.body")}</p>
          <Link href={hrRoutes.settings} className={cn(primaryLink, "mt-2")}>
            {t("error.retry")}
          </Link>
        </section>
      ) : (
        <HrSettingsForm
          // A new key after each save draws the saved settings again.
          key={JSON.stringify(settings)}
          rules={settings.rules}
          files={settings.files}
        />
      )}
    </div>
  );
}
