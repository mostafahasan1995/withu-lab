import { cn } from "@withu/ui";
import { getTranslations } from "next-intl/server";
import { routes } from "@/components/site/nav";
import { Link } from "@/i18n/navigation";
import { LoginForm } from "../../login-form";
import { AuthCard, AuthSwitch, startAuthPage, type LoginSearchParams } from "../../login-shell";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<LoginSearchParams>;
};

/** /login/user: users (ordinary accounts) sign in by phone code or by email + password. */
export default async function UserLoginPage({ params, searchParams }: Props) {
  const { locale, next, method: methodParam } = await startAuthPage(params, searchParams);
  const method = methodParam === "email" ? "email" : "phone";
  const t = await getTranslations("web.login");
  const tab = (m: "phone" | "email") =>
    cn(
      "flex-1 rounded-md px-3 py-2 text-center text-sm font-medium",
      // The raised background behind the chosen method comes from .tab-bar-segment.
      m === method ? "text-foreground" : "text-muted-foreground hover:text-foreground",
    );
  const query = (m: "phone" | "email") => ({
    ...(m === "email" ? { method: "email" } : {}),
    ...(next ? { next } : {}),
  });

  return (
    <AuthCard form="user" title={t("user.title")} subtitle={t("user.subtitle")}>
      <nav
        aria-label={t("methodLabel")}
        className="tab-bar tab-bar-segment flex gap-1 rounded-lg bg-muted p-1 [--tab-marker:var(--background)]"
      >
        {(["phone", "email"] as const).map((m) => (
          <Link
            key={m}
            href={{ pathname: routes.loginUser, query: query(m) }}
            className={tab(m)}
            aria-current={m === method ? "page" : undefined}
          >
            {t(m === "phone" ? "methodPhone" : "methodEmail")}
          </Link>
        ))}
      </nav>
      {/* Re-mounted per method, so the other form fades in. */}
      <div key={method} className="tab-panel" data-tab-panel>
        <LoginForm locale={locale} next={next || undefined} actor="ordinary" method={method} />
      </div>
      <AuthSwitch
        text={t("user.switch")}
        label={t("user.switchLink")}
        pathname={routes.loginBusiness}
        next={next}
        name="business-login"
      />
    </AuthCard>
  );
}
