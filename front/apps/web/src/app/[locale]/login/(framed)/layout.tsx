import { isLocale } from "@withu/i18n";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { SiteFrame } from "@/components/site/site-frame";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

/**
 * The chooser and the user sign-in keep the public site header and footer (they are outside the
 * (site) group). The business flow (/login/business) has its own full-page layout.
 */
export default async function LoginLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  return <SiteFrame locale={locale}>{children}</SiteFrame>;
}
