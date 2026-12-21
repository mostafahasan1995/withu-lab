import { readSession, safeRedirectPath } from "@withu/auth";
import { isLocale, type Locale } from "@withu/i18n";
import { Logo } from "@withu/theme/logo";
import { Card, CardContent, CardDescription, CardHeader, cn } from "@withu/ui";
import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { sessionConfig } from "@/lib/auth";

export type LoginSearchParams = { next?: string | string[]; method?: string | string[] };

export const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Common start of the sign-in and sign-up pages: the locale, the safe `next` path (or "") and
 * `method`. A visitor who is already signed in goes on to `next` or the account page.
 */
export async function startAuthPage(
  params: Promise<{ locale: string }>,
  searchParams: Promise<LoginSearchParams>,
  { signedInLeaves = true }: { signedInLeaves?: boolean } = {},
): Promise<{ locale: Locale; next: string; method: string | undefined }> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const next = safeRedirectPath(first(query.next), "");
  if (signedInLeaves && (await readSession(sessionConfig()))) {
    redirect(next || `/${locale}/account`);
  }
  return { locale, next, method: first(query.method) };
}

/** The page around a sign-in / sign-up card (same look as the old single login page). */
export async function AuthCard({
  form,
  title,
  subtitle,
  wide = false,
  children,
}: {
  /** `data-auth-form` of the card, for tests. */
  form: string;
  title: string;
  subtitle: string;
  /** The sign-up form is wider than the sign-in forms. */
  wide?: boolean;
  children: ReactNode;
}) {
  const tc = await getTranslations("common");
  return (
    <main className="flex flex-1 items-center justify-center bg-muted px-4 py-16">
      <Card className={cn("w-full", wide ? "max-w-2xl" : "max-w-sm")} data-auth-form={form}>
        <CardHeader className="items-center text-center">
          <Logo className="text-primary" title={tc("appName")} />
          <h1 className="text-xl leading-none font-semibold">{title}</h1>
          <CardDescription>{subtitle}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">{children}</CardContent>
      </Card>
    </main>
  );
}

/** "Question? <link>" line under a form; `next` goes along. */
export function AuthSwitch({
  text,
  label,
  pathname,
  next,
  name,
}: {
  text: string;
  label: string;
  pathname: string;
  next: string;
  /** `data-auth-link`, for tests. */
  name: string;
}) {
  return (
    <p className="text-center text-sm text-muted-foreground">
      {text}{" "}
      <Link
        href={{ pathname, query: next ? { next } : {} }}
        data-auth-link={name}
        className="font-semibold text-primary underline-offset-4 hover:underline"
      >
        {label}
      </Link>
    </p>
  );
}
