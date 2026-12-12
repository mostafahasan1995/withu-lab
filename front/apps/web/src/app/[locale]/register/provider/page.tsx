import { getTranslations } from "next-intl/server";
import { routes } from "@/components/site/nav";
import { cityOptionsOf } from "@/lib/business/warehouses";
import { translatedConfig } from "@/lib/catalog/home-data";
import {
  AuthCard,
  AuthSwitch,
  startAuthPage,
  type LoginSearchParams,
} from "../../login/login-shell";
import { ProviderSignupForm } from "./provider-signup-form";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<LoginSearchParams>;
};

/**
 * /register/provider: service-provider sign-up. A provider is a business account; it works at
 * once and lands on the business dashboard (or `next`). Cities: GET /translatedConfig, in the
 * page's language.
 */
export default async function ProviderSignupPage({ params, searchParams }: Props) {
  const { locale, next } = await startAuthPage(params, searchParams, { signedInLeaves: false });
  const t = await getTranslations("web.providerSignup");
  const cities = cityOptionsOf(await translatedConfig(locale), locale);

  return (
    <AuthCard form="provider-signup" wide title={t("title")} subtitle={t("subtitle")}>
      <ProviderSignupForm locale={locale} next={next || undefined} cities={cities} />
      <AuthSwitch
        text={t("haveAccount")}
        label={t("signIn")}
        pathname={routes.loginBusiness}
        next={next}
        name="business-login"
      />
    </AuthCard>
  );
}
