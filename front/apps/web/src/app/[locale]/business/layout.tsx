import { readSession } from "@withu/auth";
import { isLocale } from "@withu/i18n";
import { notFound, redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { BusinessShell } from "@/components/business/shell/business-shell";
import { sessionConfig } from "@/lib/auth";
import { getWorkspaceName } from "@/lib/business/data";
import { initialOf } from "@/lib/business/format";
import { businessRedirect } from "@/lib/business/guard";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

/**
 * The business (property owner) area: only business sessions. src/proxy.ts already sends
 * requests without the cookie to the login page; this also catches expired or tampered cookies
 * and sends ordinary users to their account page. The backend stays the final judge.
 */
export default async function BusinessLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const session = await readSession(sessionConfig());
  const to = businessRedirect(session, locale, `/${locale}/business`);
  if (to) redirect(to);

  const t = await getTranslations("web.business.workspace");
  const ta = await getTranslations("common.auth");
  const name = await getWorkspaceName(locale);
  const title = name ?? t("title");

  return (
    <BusinessShell
      workspace={{ title, subtitle: t("subtitle"), initial: initialOf(title) }}
      signedInAs={ta("signedInAs", { actor: ta("actors.business") })}
    >
      {children}
    </BusinessShell>
  );
}
