import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Panel } from "@/components/business/panel";
import { AccountingSettingsForm } from "@/components/business/accounting/accounting-settings-form";
import { getAccountingSettings } from "@/lib/business/accounting-settings-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("accountingSettings"), robots: { index: false } };
}

/**
 * "اعدادات المحاسبة" (design A27): document look (colour, signature, manager name), the
 * sale/return policy, and the accounting account of each payment method. One set per owner,
 * read and saved with the owner's token (src/lib/business/accounting-settings*.ts). Guarded by
 * ../../layout.tsx.
 */
export default async function AccountingSettingsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const saved = (await searchParams).saved === "1";
  const t = await getTranslations("web.business.accountingSettings");
  const result = await getAccountingSettings(locale);

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-6">
      <header className="min-w-0">
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t("title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>
      {saved && result.state === "ok" ? (
        <p
          role="status"
          data-saved="accounting-settings"
          className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm font-medium text-success"
        >
          {t("saved")}
        </p>
      ) : null}
      {result.state === "ok" ? (
        <AccountingSettingsForm initial={result.settings} />
      ) : (
        <Panel role="alert" data-settings-error="true" className="flex flex-col items-start gap-3">
          <p className="text-sm text-foreground">{t("error")}</p>
        </Panel>
      )}
    </div>
  );
}
