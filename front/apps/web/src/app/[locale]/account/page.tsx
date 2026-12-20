import { readSession } from "@withu/auth";
import { isLocale } from "@withu/i18n";
import { notFound, redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { accountRoutes } from "@/lib/account/routes";
import { sessionConfig } from "@/lib/auth";
import { accountRedirect } from "@/lib/business/guard";

type Props = { params: Promise<{ locale: string }> };

/**
 * /account, protected by ./layout.tsx and src/proxy.ts. Business accounts land here after login
 * and go on to their own area (/business); ordinary users open their dashboard, whose first page
 * is the bookings (the design has no overview).
 */
export default async function AccountPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const session = await readSession(sessionConfig());
  redirect(accountRedirect(session, locale) ?? `/${locale}${accountRoutes.bookings}`);
}
