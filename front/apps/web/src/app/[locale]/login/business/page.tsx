import { getTranslations } from "next-intl/server";
import { routes } from "@/components/site/nav";
import { LoginForm } from "../login-form";
import { AuthCard, AuthSwitch, startAuthPage, type LoginSearchParams } from "../login-shell";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<LoginSearchParams>;
};

/**
 * /login/business: business accounts (service providers) sign in by phone code only. New
 * providers sign up from here (/register/provider), `next` kept.
 */
export default async function BusinessLoginPage({ params, searchParams }: Props) {
  const { locale, next } = await startAuthPage(params, searchParams);
  const t = await getTranslations("web.login");

  return (
    <AuthCard form="business" title={t("businessForm.title")} subtitle={t("businessForm.subtitle")}>
      <LoginForm locale={locale} next={next || undefined} actor="business" method="phone" />
      <div className="flex flex-col gap-2">
        <AuthSwitch
          text={t("businessForm.noAccount")}
          label={t("businessForm.signUp")}
          pathname={routes.becomeProvider}
          next={next}
          name="provider-signup"
        />
        <AuthSwitch
          text={t("businessForm.switch")}
          label={t("businessForm.switchLink")}
          pathname={routes.loginUser}
          next={next}
          name="user-login"
        />
      </div>
    </AuthCard>
  );
}
