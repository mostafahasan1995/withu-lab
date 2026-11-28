"use client";

import type { Locale } from "@withu/i18n";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { CloseIcon, GlobeIcon, LogoutIcon } from "@/components/icons";
import { Link, usePathname } from "@/i18n/navigation";
import { logoutAction } from "@/lib/auth-actions";
import type { NavBadges } from "./nav";
import { SidebarContent } from "./sidebar";
import { Topbar } from "./topbar";
import type { Workspace } from "./workspace-switcher";

type Props = {
  children: React.ReactNode;
  badges: NavBadges;
  workspaces: readonly Workspace[];
  currentWorkspace: string;
  /** "Signed in as …" line of the account menu. */
  signedInAs: string;
};

const menuRow =
  "flex h-10 w-full items-center gap-2 rounded-md px-3 text-sm text-foreground hover:bg-accent";

function AccountMenu({ signedInAs }: { signedInAs: string }) {
  const t = useTranslations("admin.topbar");
  const ta = useTranslations("common.auth");
  const locale = useLocale() as Locale;
  const other: Locale = locale === "ar" ? "en" : "ar";
  const pathname = usePathname();
  return (
    <div className="flex flex-col gap-1">
      <p className="px-3 py-2 text-xs text-muted-foreground">{signedInAs}</p>
      <Link href={pathname} locale={other} lang={other} hrefLang={other} className={menuRow}>
        <GlobeIcon className="size-4" />
        {t("switchLanguage")}
      </Link>
      <form action={logoutAction}>
        <input type="hidden" name="locale" value={locale} />
        <button type="submit" className={menuRow}>
          <LogoutIcon className="size-4 rtl:rotate-180" />
          {ta("signOut")}
        </button>
      </form>
    </div>
  );
}

/**
 * Admin app frame: right sidebar (left in English) on large screens, a drawer below lg, and the
 * top bar. Every page of the (app) group renders inside it.
 */
export function AdminShell({ children, badges, workspaces, currentWorkspace, signedInAs }: Props) {
  const t = useTranslations("admin.topbar");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const pathname = usePathname();
  const workspace = workspaces.find((w) => w.key === currentWorkspace) ?? workspaces[0];

  // Close the menus on navigation (reset during render, see react.dev "you might not need an
  // effect") and with Escape.
  const [shownPath, setShownPath] = useState(pathname);
  if (shownPath !== pathname) {
    setShownPath(pathname);
    setDrawerOpen(false);
    setAccountOpen(false);
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        setAccountOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const sidebar = (footer?: React.ReactNode) => (
    <SidebarContent
      badges={badges}
      workspaces={workspaces}
      currentWorkspace={currentWorkspace}
      onNavigate={() => setDrawerOpen(false)}
      footer={footer}
    />
  );

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 overflow-y-auto border-e border-border bg-card lg:block">
        {sidebar()}
      </aside>

      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-scrim/40"
            aria-label={t("closeMenu")}
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            id="admin-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={t("openMenu")}
            className="absolute inset-y-0 start-0 w-[85%] max-w-80 overflow-y-auto bg-card shadow-xl"
          >
            <button
              type="button"
              className="absolute end-3 top-3 flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
              aria-label={t("closeMenu")}
              onClick={() => setDrawerOpen(false)}
            >
              <CloseIcon className="size-5" />
            </button>
            {sidebar(
              <div className="border-t border-border pt-3">
                <AccountMenu signedInAs={signedInAs} />
              </div>,
            )}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          workspaceTitle={workspace?.title ?? ""}
          onOpenDrawer={() => setDrawerOpen(true)}
          drawerOpen={drawerOpen}
          onToggleAccount={() => setAccountOpen((v) => !v)}
          accountOpen={accountOpen}
          accountMenu={<AccountMenu signedInAs={signedInAs} />}
        />
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
