import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getSitePage } from "@/lib/content/data";
import { ContentError, PolicyPage } from "./policy-page";

export type RouteProps = { params: Promise<{ locale: string }> };

/** Title and description of a content page (`web.content.{key}.meta`). */
export function policyMetadata(key: "terms" | "privacy" | "contact") {
  return async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
    const { locale } = await params;
    if (!isLocale(locale)) return {};
    const t = await getTranslations({ locale, namespace: `web.content.${key}.meta` });
    return { title: t("title"), description: t("description") };
  };
}

/** `/terms` and `/privacy`: the page as the admin saved it (`GET settings/site-page/{key}`). */
export function policyRoute(key: "terms" | "privacy") {
  return async function PolicyRoute({ params }: RouteProps) {
    const { locale } = await params;
    if (!isLocale(locale)) notFound();
    setRequestLocale(locale);
    const result = await getSitePage(locale, key);
    if (result.state === "error") return <ContentError page={key} />;
    return <PolicyPage page={{ ...result.page, key }} />;
  };
}
