import { readSession } from "@withu/auth";
import { isLocale } from "@withu/i18n";
import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { UserShell } from "@/components/account/user-shell";
import { sessionConfig } from "@/lib/auth";
import { accountRedirect } from "@/lib/business/guard";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

/**
 * The ordinary user's dashboard ("مساحة الافراد"): sidebar + top bar around its pages. ../layout.tsx
 * already sends visitors without a session to the login page; business accounts go to their
 * own area. Every read and write uses the user's own token, so the backend only ever returns or
 * changes this user's data.
 */
export default async function UserDashboardLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const session = await readSession(sessionConfig());
  const to = accountRedirect(session, locale);
  if (to) redirect(to);
  const ta = await getTranslations("common.auth");

  return (
    <UserShell signedInAs={ta("signedInAs", { actor: ta("actors.ordinary") })}>
      {children}
    </UserShell>
  );
}
