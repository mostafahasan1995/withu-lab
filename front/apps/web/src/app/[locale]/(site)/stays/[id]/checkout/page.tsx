import { cn } from "@withu/ui";
import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CheckoutPage } from "@/components/checkout/checkout-page";
import { siteContainer } from "@/components/site/container";
import { Link } from "@/i18n/navigation";
import { loginHref } from "@/lib/login-routes";
import { parseCheckout } from "@/lib/stays/checkout";
import { getStay, getStayCalendar, viewerToken } from "@/lib/stays/stay-data";

type Query = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Query> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.checkout.meta" });
  return { title: t("title"), robots: { index: false } };
}

/** Now in app time (Asia/Riyadh, UTC+3): today and the current hour, for the editor. */
function appNow() {
  const local = new Date(Date.now() + 3 * 3_600_000);
  return { today: local.toISOString().slice(0, 10), hourNow: local.getUTCHours() };
}

/** The query string as it came (the sign-in brings the guest back to the same choice). */
function queryText(query: Query): string {
  const out = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) {
      out.append(key, item);
    }
  }
  return out.toString();
}

/**
 * The checkout of a stay (/[locale]/stays/[id]/checkout?mode=&from=&to=&adults=&children=&services=),
 * the link of the stay page's "حجز" / "طلب حجز". It needs a signed-in user (a guest signs in first
 * and comes back here); a link that is not usable sends the guest back to the stay page.
 */
export default async function StayCheckoutPage({ params, searchParams }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const here = `/${locale}/stays/${encodeURIComponent(id)}/checkout`;
  if (!(await viewerToken())) {
    const search = queryText(query);
    redirect(loginHref(locale, "user", search ? `${here}?${search}` : here));
  }
  const result = await getStay(locale, id);
  if (result.state === "not_found") notFound();
  const choice = parseCheckout(query);
  const t = await getTranslations("web.checkout");

  if (result.state === "error" || !choice) {
    const error = result.state === "error";
    const ts = await getTranslations("web.stay.error");
    return (
      <main className={cn(siteContainer, "flex-1 py-20")}>
        <section
          role="alert"
          data-state={error ? "error" : "invalid"}
          className="flex flex-col items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
        >
          <h1 className="text-xl font-bold text-destructive">
            {error ? ts("title") : t("notFound.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{error ? ts("body") : t("notFound.body")}</p>
          <Link
            href={`/stays/${encodeURIComponent(id)}`}
            className="mt-3 inline-flex h-11 items-center rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
          >
            {t("notFound.back")}
          </Link>
        </section>
      </main>
    );
  }

  const calendar = await getStayCalendar(locale, id);
  const { stay } = result;
  return (
    <main className={cn(siteContainer, "flex-1")}>
      <CheckoutPage
        stay={{
          id: stay.id,
          title: stay.title,
          city: stay.city,
          district: stay.district,
          photos: stay.photos.slice(0, 1),
          rating: stay.rating,
          instant: stay.instant,
          services: stay.services,
          capacity: stay.capacity,
          minStay: stay.minStay,
          maxStay: stay.maxStay,
          terms: stay.terms,
        }}
        calendar={calendar}
        initial={choice}
        {...appNow()}
      />
    </main>
  );
}
