import { readSession, safeRedirectPath } from "@withu/auth";
import { isLocale, type Locale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BusinessSplitShell } from "@/components/business-auth/split-shell";
import { BriefcaseIcon } from "@/components/site/icons";
import { api, sessionConfig } from "@/lib/auth";
import { hasBusinessProfile } from "@/lib/business-auth";
import { getData } from "@/lib/business/data";
import { cityOptionsOf } from "@/lib/business/warehouses";
import { translatedConfig } from "@/lib/catalog/home-data";
import { loginHref } from "@/lib/login-routes";
import { first, type LoginSearchParams } from "../../login/login-shell";
import { ProviderSignupForm } from "./provider-signup-form";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<LoginSearchParams>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.providerSignup.meta" });
  return { title: t("title") };
}

/**
 * `GET business/profile` -> `user`: whether the signed-in account has its business profile;
 * null when the token is refused (the session is gone on the backend).
 */
async function profileState(locale: Locale, token: string): Promise<"set" | "missing" | null> {
  const result = await getData(api(locale, token), "/api/v1/business/profile", "");
  if (!result.ok) return result.status === 401 ? null : "missing";
  const data = result.data;
  const user = typeof data === "object" && data !== null && "user" in data ? data.user : null;
  return hasBusinessProfile(user) ? "set" : "missing";
}

/**
 * /register/provider (design B04): the business flow's sign-up form. Only for a signed-in
 * business account without a business profile (a new phone after its code); a guest starts the
 * flow at the phone step (old links land there too), an account with a profile goes on to the
 * dashboard (or `next`), a user account to its own page. Cities: GET /translatedConfig.
 */
export default async function ProviderSignupPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const next = safeRedirectPath(first((await searchParams).next), "");

  const session = await readSession(sessionConfig());
  if (!session) redirect(loginHref(locale, "business", next || undefined));
  if (session.actor !== "business") redirect(next || `/${locale}/account`);
  const profile = await profileState(locale, session.accessToken);
  if (profile === null) redirect(loginHref(locale, "business", next || undefined));
  if (profile === "set") redirect(next || `/${locale}/business`);

  const t = await getTranslations("web.providerSignup");
  const cities = cityOptionsOf(await translatedConfig(locale), locale);

  return (
    <BusinessSplitShell form="provider-signup">
      <div className="w-full max-w-[37.5rem]">
        <p className="flex items-center gap-2 text-xs font-medium text-primary">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-highlight" />
          {t("eyebrow")}
        </p>
        <div className="mt-3 flex items-center gap-3">
          <span className="flex size-[2.875rem] shrink-0 items-center justify-center rounded-xl border border-border-strong/40 bg-accent text-primary">
            <BriefcaseIcon className="size-5" strokeWidth={1.75} />
          </span>
          <h1 className="text-2xl font-bold text-foreground sm:text-[1.75rem]">{t("title")}</h1>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">{t("subtitle")}</p>
        <ProviderSignupForm locale={locale} next={next || undefined} cities={cities} />
      </div>
    </BusinessSplitShell>
  );
}
