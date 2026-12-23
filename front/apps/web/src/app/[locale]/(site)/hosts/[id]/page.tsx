import { cn } from "@withu/ui";
import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { HostPage } from "@/components/host/host-page";
import { siteContainer } from "@/components/site/container";
import { routes } from "@/components/site/nav";
import { Link } from "@/i18n/navigation";
import { getHost, getHostStays } from "@/lib/hosts/host-data";
import { hostPageState } from "@/lib/hosts/host-profile";
import { readerOf } from "@/lib/stays/filters";

type Props = {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.host.meta" });
  const result = await getHost(locale, id);
  if (result.state === "ok") {
    return {
      title: result.host.name || t("fallbackTitle"),
      ...(result.host.about ? { description: result.host.about.slice(0, 160) } : {}),
    };
  }
  return { title: result.state === "not_found" ? t("notFoundTitle") : t("fallbackTitle") };
}

/**
 * Public host profile (/[locale]/hosts/[id]): the host of GET /profile/:id with the reviews about
 * them, and their public units (GET /displayActiveUnits?owner_id=…), searchable and paged in the
 * URL (`q`, `page`). An unknown or deactivated host is "not found" (404).
 */
export default async function HostProfilePage({ params, searchParams }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const result = await getHost(locale, id);
  if (result.state === "not_found") notFound();

  if (result.state === "error") {
    const t = await getTranslations("web.host.error");
    const tn = await getTranslations("web.host.notFound");
    return (
      <main className={cn(siteContainer, "flex-1 py-20")}>
        <section
          role="alert"
          data-state="error"
          className="flex flex-col items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
        >
          <h1 className="text-xl font-bold text-destructive">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("body")}</p>
          <Link
            href={routes.stays}
            className="mt-3 inline-flex h-11 items-center rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
          >
            {tn("back")}
          </Link>
        </section>
      </main>
    );
  }

  const state = hostPageState(readerOf(await searchParams));
  const units = await getHostStays(locale, result.host.id, state.search, state.page);
  return (
    <main className={cn(siteContainer, "flex-1")}>
      <HostPage host={result.host} units={units} state={state} />
    </main>
  );
}
