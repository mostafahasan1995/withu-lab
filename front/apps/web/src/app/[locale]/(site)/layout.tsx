import { isLocale } from "@withu/i18n";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { SiteFrame } from "@/components/site/site-frame";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

/** Public pages (home, stays, experiences, account): the site header and footer. */
export default async function SiteLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  // Layouts render alongside the pages: set the locale here too, before anything reads it.
  setRequestLocale(locale);
  return <SiteFrame locale={locale}>{children}</SiteFrame>;
}
