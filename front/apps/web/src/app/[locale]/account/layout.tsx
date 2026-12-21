import { readSession } from "@withu/auth";
import { isLocale } from "@withu/i18n";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { sessionConfig } from "@/lib/auth";
import { loginHref } from "@/lib/login-routes";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

/**
 * Account pages need a valid business or ordinary session. src/proxy.ts already sends
 * requests without the cookie to the user sign-in form; this also catches expired or tampered
 * cookies.
 */
export default async function AccountLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  if (!(await readSession(sessionConfig()))) {
    redirect(loginHref(locale, "user", `/${locale}/account`));
  }
  return children;
}
