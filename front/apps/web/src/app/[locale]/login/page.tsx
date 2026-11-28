import { readSession, safeRedirectPath } from "@withu/auth";
import { isLocale } from "@withu/i18n";
import { Logo } from "@withu/theme/logo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, cn } from "@withu/ui";
import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { sessionConfig } from "@/lib/auth";
import { LoginForm } from "./login-form";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string | string[]; method?: string | string[] }>;
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Business and ordinary sign-in (Server Action, see src/lib/auth-actions.ts). */
export default async function LoginPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const next = safeRedirectPath(first(query.next), "");
  const method = first(query.method) === "email" ? "email" : "phone";
  if (await readSession(sessionConfig())) redirect(next || `/${locale}/account`);

  const t = await getTranslations("web.login");
  const tc = await getTranslations("common");
  const tab = (m: "phone" | "email") =>
    cn(
      "flex-1 rounded-md px-3 py-2 text-center text-sm font-medium",
      m === method ? "bg-background text-foreground shadow-sm" : "text-muted-foreground",
    );
  const query_ = (m: "phone" | "email") => ({
    ...(m === "email" ? { method: "email" } : {}),
    ...(next ? { next } : {}),
  });

  return (
    <main className="flex flex-1 items-center justify-center bg-muted px-4 py-16">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <Logo className="text-primary" title={tc("appName")} />
          <CardTitle>{t("title")}</CardTitle>
          <CardDescription>{t("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <nav className="flex gap-1 rounded-lg bg-muted p-1">
            {(["phone", "email"] as const).map((m) => (
              <Link
                key={m}
                href={{ pathname: "/login", query: query_(m) }}
                className={tab(m)}
                aria-current={m === method ? "page" : undefined}
              >
                {t(m === "phone" ? "methodPhone" : "methodEmail")}
              </Link>
            ))}
          </nav>
          <LoginForm key={method} locale={locale} next={next || undefined} method={method} />
        </CardContent>
      </Card>
    </main>
  );
}
