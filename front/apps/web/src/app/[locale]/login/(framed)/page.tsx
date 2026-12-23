import { Logo } from "@withu/theme/logo";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BuildingIcon, UserIcon } from "@/components/site/icons";
import { routes } from "@/components/site/nav";
import { Link } from "@/i18n/navigation";
import { loginHref, loginKindFor } from "@/lib/login-routes";
import { AuthSwitch, startAuthPage, type LoginSearchParams } from "../login-shell";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<LoginSearchParams>;
};

const choices = [
  { kind: "user", href: routes.loginUser, Icon: UserIcon },
  { kind: "business", href: routes.loginBusiness, Icon: BuildingIcon },
] as const;

/**
 * /login: chooser between the user and the business sign-in forms; `next` goes along.
 * Old links still land on the right form: `?method=email` (the old email tab) opens the user
 * form, and a `next` inside the business area or the account pages opens that page's form.
 */
export default async function LoginChooserPage({ params, searchParams }: Props) {
  const { locale, next, method } = await startAuthPage(params, searchParams);
  if (method === "email") redirect(loginHref(locale, "user", next || undefined, "email"));
  const kind = next ? loginKindFor(next) : null;
  if (kind) redirect(loginHref(locale, kind, next));

  const t = await getTranslations("web.login");
  const tc = await getTranslations("common");

  return (
    <main className="flex flex-1 items-center justify-center bg-muted px-4 py-16">
      <div className="flex w-full max-w-2xl flex-col items-center gap-8" data-auth-form="chooser">
        <div className="flex flex-col items-center gap-2 text-center">
          <Logo className="text-primary" title={tc("appName")} />
          <h1 className="text-2xl font-bold">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <ul className="grid w-full gap-4 sm:grid-cols-2">
          {choices.map(({ kind: choice, href, Icon }) => (
            <li key={choice}>
              <Link
                href={{ pathname: href, query: next ? { next } : {} }}
                data-login-choice={choice}
                className="flex h-full flex-col items-center gap-3 rounded-lg border border-border bg-card p-6 text-center text-card-foreground shadow-sm transition-colors duration-(--duration-fast) hover:border-primary hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Icon className="size-6" />
                </span>
                <span className="text-lg font-semibold">{t(`chooser.${choice}.title`)}</span>
                <span className="text-sm text-muted-foreground">
                  {t(`chooser.${choice}.description`)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <AuthSwitch
          text={t("businessForm.noAccount")}
          label={t("businessForm.signUp")}
          pathname={routes.becomeProvider}
          next={next}
          name="provider-signup"
        />
      </div>
    </main>
  );
}
