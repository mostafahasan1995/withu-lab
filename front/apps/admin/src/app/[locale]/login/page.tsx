import { readSession, safeRedirectPath } from "@withu/auth";
import { isLocale } from "@withu/i18n";
import { Logo } from "@withu/theme/logo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@withu/ui";
import { notFound } from "next/navigation";
import { redirect } from "@/lib/redirect";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sessionConfig } from "@/lib/auth";
import { LoginForm } from "./login-form";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string | string[] }>;
};

/** Admin and employee sign-in (Server Action, see src/lib/auth-actions.ts). */
export default async function LoginPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const { next: rawNext } = await searchParams;
  const next = safeRedirectPath(Array.isArray(rawNext) ? rawNext[0] : rawNext, "");
  if (await readSession(sessionConfig())) redirect(next || `/${locale}`);

  const t = await getTranslations("admin.login");
  const tc = await getTranslations("common");

  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted px-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <Logo className="text-primary" title={tc("appName")} />
          <CardTitle>{t("title")}</CardTitle>
          <CardDescription>{t("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm locale={locale} next={next || undefined} />
        </CardContent>
      </Card>
    </main>
  );
}
