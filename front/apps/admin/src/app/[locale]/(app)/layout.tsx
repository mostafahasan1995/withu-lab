import { readSession } from "@withu/auth";
import { isLocale } from "@withu/i18n";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { redirect } from "@/lib/redirect";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/shell/admin-shell";
import type { Workspace } from "@/components/shell/workspace-switcher";
import { sessionConfig } from "@/lib/auth";
import { getNavBadges } from "@/lib/dashboard/data";
import { readPreferences } from "@/lib/preferences";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

/**
 * Every page in this group needs a valid admin or employee session. src/proxy.ts already
 * sends requests without the cookie to the login page; this also catches expired or
 * tampered cookies. The backend stays the final judge of permissions.
 */
export default async function ProtectedLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const session = await readSession(sessionConfig());
  if (!session) redirect(`/${locale}/login`);
  const t = await getTranslations("admin.workspace");
  const ta = await getTranslations("common.auth");

  // One workspace today; a landlord workspace becomes a second entry here.
  const workspaces: Workspace[] = [
    {
      key: "admin",
      title: t("admin.title"),
      subtitle: t("admin.subtitle"),
      initial: "W",
      href: `/${locale}`,
    },
  ];

  return (
    <AdminShell
      badges={await getNavBadges(locale)}
      workspaces={workspaces}
      currentWorkspace="admin"
      signedInAs={ta("signedInAs", { actor: ta(`actors.${session.actor}`) })}
      preferences={readPreferences(await cookies())}
    >
      {children}
    </AdminShell>
  );
}
