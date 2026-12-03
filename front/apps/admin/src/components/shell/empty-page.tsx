import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { PageKey } from "./nav";

type Props = { params: Promise<{ locale: string }> };

/**
 * Page of a nav item that is not built yet: its title and a short note. Each route file is
 * `export default emptyPage("key")` plus `generateMetadata = pageMetadata("key")`.
 */
export function emptyPage(key: PageKey) {
  return async function EmptyPage({ params }: Props) {
    const { locale } = await params;
    if (!isLocale(locale)) notFound();
    setRequestLocale(locale);
    const t = await getTranslations("admin");
    return (
      <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t(`nav.${key}`)}</h1>
        <section className="rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
          <p className="font-bold text-foreground">{t("pages.emptyTitle")}</p>
          <p className="mt-2 text-sm text-muted-foreground">{t("pages.emptyBody")}</p>
        </section>
      </div>
    );
  };
}

export function pageMetadata(key: PageKey) {
  return async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { locale } = await params;
    if (!isLocale(locale)) return {};
    const t = await getTranslations({ locale, namespace: "admin.nav" });
    return { title: t(key) };
  };
}
