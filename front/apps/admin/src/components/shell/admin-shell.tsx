"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { CloseIcon, LogoutIcon } from "@/components/icons";
import { SlidersIcon } from "@/components/preferences/icons";
import { PREFERENCES_ID, PreferencesDrawer } from "@/components/preferences/preferences-drawer";
import { usePathname } from "@/i18n/navigation";
import { logoutAction } from "@/lib/auth-actions";
import { DEFAULT_PREFERENCES, type Preferences } from "@/lib/preferences";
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
  /** Theme and accent from the cookies, for the preferences drawer (default: light, brand). */
  preferences?: Preferences;
};

const menuRow =
  "flex h-10 w-full items-center gap-2 rounded-md px-3 text-sm text-foreground hover:bg-accent";

/** Account block at the bottom of the sidebar: who is signed in, the preferences, sign out. */
function AccountMenu({
  signedInAs,
  onOpenPreferences,
}: {
  signedInAs: string;
  onOpenPreferences: () => void;
}) {
  const tp = useTranslations("admin.preferences");
  const ta = useTranslations("common.auth");
  const locale = useLocale();
  return (
    <div className="flex flex-col gap-1">
      <p className="px-3 py-2 text-xs text-muted-foreground">{signedInAs}</p>
      <button
        type="button"
        className={menuRow}
        aria-controls={PREFERENCES_ID}
        onClick={onOpenPreferences}
      >
        <SlidersIcon className="size-4" />
        {tp("title")}
      </button>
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
export function AdminShell({
  children,
  badges,
  workspaces,
  currentWorkspace,
  signedInAs,
  preferences = DEFAULT_PREFERENCES,
}: Props) {
  const t = useTranslations("admin.topbar");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const pathname = usePathname();
  const workspace = workspaces.find((w) => w.key === currentWorkspace) ?? workspaces[0];

  // Close the menus on navigation (reset during render, see react.dev "you might not need an
  // effect") and with Escape.
  const [shownPath, setShownPath] = useState(pathname);
  if (shownPath !== pathname) {
    setShownPath(pathname);
    setDrawerOpen(false);
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openPreferences = () => {
    setDrawerOpen(false);
    setPreferencesOpen(true);
  };
  const account = (
    <div className="border-t border-border pt-3">
      <AccountMenu signedInAs={signedInAs} onOpenPreferences={openPreferences} />
    </div>
  );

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
        {sidebar(account)}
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
            {sidebar(account)}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          workspaceTitle={workspace?.title ?? ""}
          onOpenDrawer={() => setDrawerOpen(true)}
          drawerOpen={drawerOpen}
          onOpenPreferences={openPreferences}
          preferencesOpen={preferencesOpen}
        />
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
      <PreferencesDrawer
        open={preferencesOpen}
        onClose={() => setPreferencesOpen(false)}
        initial={preferences}
      />
    </div>
  );
}
