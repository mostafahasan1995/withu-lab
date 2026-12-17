import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { TermsError, TermsSaved } from "@/components/business/terms/terms-notices";
import { TermsForm } from "@/components/business/terms/terms-form";
import type { SearchParams } from "@/lib/business/query";
import { getTerms } from "@/lib/business/terms-data";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.meta" });
  return { title: t("terms"), robots: { index: false } };
}

/**
 * The owner's booking terms (one set for the whole account; every property and unit uses it):
 * refundable insurance, the days rule of cancellations, the terms and the cancellation policy.
 * Read and saved with the owner's token (src/lib/business/terms*.ts). Guarded by ../layout.tsx.
 */
export default async function BusinessTermsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const saved = (await searchParams).saved === "1";
  const t = await getTranslations("web.business.terms");
  const result = await getTerms(locale);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <header className="min-w-0">
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t("title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>
      {saved && result.state === "ok" ? <TermsSaved /> : null}
      {result.state === "ok" ? <TermsForm initial={result.terms} /> : <TermsError />}
    </div>
  );
}
