import { cn } from "@withu/ui";
import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { siteContainer } from "@/components/site/container";
import { routes } from "@/components/site/nav";
import { StayPage } from "@/components/stay/stay-page";
import { Link } from "@/i18n/navigation";
import { loginHref } from "@/lib/login-routes";
import { getStay, getStayCalendar, viewerToken } from "@/lib/stays/stay-data";

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.stay.meta" });
  const result = await getStay(locale, id);
  if (result.state === "ok") {
    return {
      title: result.stay.title || t("fallbackTitle"),
      ...(result.stay.description ? { description: result.stay.description.slice(0, 160) } : {}),
    };
  }
  return { title: result.state === "not_found" ? t("notFoundTitle") : t("fallbackTitle") };
}

/** Now in app time (Asia/Riyadh, UTC+3): today and the current hour, for the booking box. */
function appNow() {
  const local = new Date(Date.now() + 3 * 3_600_000);
  return { today: local.toISOString().slice(0, 10), hourNow: local.getUTCHours() };
}

/**
 * Public stay details (/[locale]/stays/[id]): the unit of GET /showUnitById/:id with its owner,
 * reviews and terms, its blocked and booked days, and the booking box with the live quote.
 * A unit that does not exist or is not public is "not available" (404).
 */
export default async function StayDetailsPage({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const result = await getStay(locale, id);
  if (result.state === "not_found") notFound();

  if (result.state === "error") {
    const t = await getTranslations("web.stay.error");
    const tn = await getTranslations("web.stay.notFound");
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

  const [calendar, token] = await Promise.all([getStayCalendar(locale, id), viewerToken()]);
  const here = `/${locale}/stays/${encodeURIComponent(id)}`;
  return (
    <main className={cn(siteContainer, "flex-1")}>
      <StayPage
        stay={result.stay}
        calendar={calendar}
        signedIn={token !== null}
        loginHref={token ? null : loginHref(locale, "user", here)}
        {...appNow()}
      />
    </main>
  );
}
