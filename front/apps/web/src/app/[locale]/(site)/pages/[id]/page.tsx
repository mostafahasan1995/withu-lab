import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { GeneralPageView } from "@/components/content/general-page";
import { ContentError } from "@/components/content/policy-page";
import { getGeneralPage } from "@/lib/content/data";

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale)) return {};
  const result = await getGeneralPage(locale, id);
  if (result.state !== "ok") return {};
  const { page } = result;
  return {
    title: page.title || page.name,
    description: page.metaDescription || page.subTitle || undefined,
    keywords: page.metaKeywords || undefined,
  };
}

/** A general page by id (`pages` table): active pages only, anything else is 404. */
export default async function GeneralPageRoute({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const result = await getGeneralPage(locale, id);
  if (result.state === "not_found") notFound();
  if (result.state === "error") return <ContentError />;
  return <GeneralPageView page={result.page} />;
}
