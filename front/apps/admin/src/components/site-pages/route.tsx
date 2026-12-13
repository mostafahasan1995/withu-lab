import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getSitePage } from "@/lib/site-pages/data";
import { SITE_PAGE_PATHS, SITE_PAGES_NS as NS, type SitePageKey } from "@/lib/site-pages/types";
import { ContactEditor, PolicyEditor } from "./editors";
import { PageHeader } from "./page-header";

type Props = { params: Promise<{ locale: string }> };

/** Shown when the backend cannot be read (or the session expired): the title and a retry link. */
async function LoadError({ pageKey }: { pageKey: SitePageKey }) {
  const t = await getTranslations(NS);
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-site-page-error={pageKey}>
      <PageHeader title={t(`pages.${pageKey}`)} description={t(`descriptions.${pageKey}`)} />
      <section className="rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
        <p className="font-bold text-foreground">{t("loadError.title")}</p>
        <p className="mt-2 text-sm text-muted-foreground">{t("loadError.body")}</p>
        <Link
          href={SITE_PAGE_PATHS[pageKey]}
          className="mt-4 inline-flex h-9 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-accent"
        >
          {t("loadError.retry")}
        </Link>
      </section>
    </div>
  );
}

/**
 * Route file of a site page: `export default sitePageRoute("terms")` and
 * `generateMetadata = sitePageMetadata("terms")`. The editor gets the stored page from the API.
 */
export function sitePageRoute(pageKey: SitePageKey) {
  return async function SitePageRoute({ params }: Props) {
    const { locale } = await params;
    if (!isLocale(locale)) notFound();
    setRequestLocale(locale);
    const result = await getSitePage(locale, pageKey);
    if (result.state !== "ok") return <LoadError pageKey={pageKey} />;
    return pageKey === "contact" ? (
      <ContactEditor initial={result.page} />
    ) : (
      <PolicyEditor initial={result.page} />
    );
  };
}

export function sitePageMetadata(pageKey: SitePageKey) {
  return async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { locale } = await params;
    if (!isLocale(locale)) return {};
    const t = await getTranslations({ locale, namespace: NS });
    return { title: t(`pages.${pageKey}`) };
  };
}
