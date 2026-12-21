import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BusinessAuthHeading, BusinessSplitShell } from "@/components/business-auth/split-shell";
import { BusinessAuthForm } from "../business-auth-form";
import { startAuthPage, type LoginSearchParams } from "../login-shell";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<LoginSearchParams>;
};

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.businessAuth.meta" });
  return { title: t("title") };
}

/**
 * /login/business (design B03): business sign-in and service-provider sign-up, one flow. The
 * phone gets a code by WhatsApp or SMS; after the code an account with a business profile opens
 * the dashboard (or `next`), a new one the sign-up form (/register/provider) first.
 * «اشترك كمزود خدمة» in the header opens this page.
 */
export default async function BusinessLoginPage({ params, searchParams }: Props) {
  const { locale, next } = await startAuthPage(params, searchParams);

  return (
    <BusinessSplitShell form="business">
      <div className="w-full max-w-[34.5rem]">
        <BusinessAuthHeading />
        <BusinessAuthForm locale={locale} next={next || undefined} />
      </div>
    </BusinessSplitShell>
  );
}
