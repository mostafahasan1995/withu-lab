"use client";

import type { Locale } from "@withu/i18n";
import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { CloseIcon, GlobeIcon, LogoutIcon, MenuIcon } from "@/components/business/icons";
import { Link, usePathname } from "@/i18n/navigation";
import { logoutAction } from "@/lib/auth-actions";

/**
 * Frame shared by the dashboards of the web app (business owner and ordinary user), in the admin
 * app's layout: sidebar at the start side on large screens, a drawer below lg, and a top bar
 * (the dashboard's own start content and tools, then the menu buttons with the account menu).
 */

type SidebarSlot = (props: { onNavigate?: () => void; footer?: ReactNode }) => ReactNode;

type Props = {
  children: ReactNode;
  /** Prefix of the drawer and account menu ids (`<id>-drawer`, `<id>-account-menu`). */
  id: string;
  /** "Signed in as …" line of the account menu. */
  signedInAs: string;
  /** The sidebar body (desktop: as is; drawer: with `onNavigate` and the account block). */
  sidebar: SidebarSlot;
  /** Start of the top bar: a breadcrumb or a title. */
  topbarStart: ReactNode;
  /** Buttons before the menu buttons (search, notifications, …). */
  topbarTools?: ReactNode;
};

const menuRow =
  "flex h-10 w-full items-center gap-2 rounded-md px-3 text-sm text-foreground hover:bg-accent";

export const shellIconButton =
  "relative flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-accent";

function AccountMenu({ signedInAs }: { signedInAs: string }) {
  const t = useTranslations("web.business.topbar");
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

export function DashboardShell({
  children,
  id,
  signedInAs,
  sidebar,
  topbarStart,
  topbarTools,
}: Props) {
  const t = useTranslations("web.business.topbar");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const pathname = usePathname();
  const drawerId = `${id}-drawer`;
  const menuId = `${id}-account-menu`;

  // Close the menus on navigation (reset during render) and with Escape.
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

  return (
    <div className="flex min-h-dvh flex-1">
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 overflow-y-auto border-e border-border bg-card lg:block print:hidden">
        {sidebar({})}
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
            id={drawerId}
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
            {sidebar({
              onNavigate: () => setDrawerOpen(false),
              footer: (
                <div className="border-t border-border pt-3">
                  <AccountMenu signedInAs={signedInAs} />
                </div>
              ),
            })}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[4.5rem] items-center gap-3 border-b border-border bg-card px-4 lg:px-6 print:hidden">
          {topbarStart}
          {topbarTools}

          <button
            type="button"
            className={cn(shellIconButton, "lg:hidden")}
            aria-label={t("openMenu")}
            aria-expanded={drawerOpen}
            aria-controls={drawerId}
            onClick={() => setDrawerOpen(true)}
          >
            <MenuIcon className="size-5" />
          </button>
          <div className="relative hidden lg:block">
            <button
              type="button"
              className={shellIconButton}
              aria-label={t("accountMenu")}
              aria-expanded={accountOpen}
              aria-controls={menuId}
              onClick={() => setAccountOpen((v) => !v)}
            >
              <MenuIcon className="size-5" />
            </button>
            {accountOpen ? (
              <div
                id={menuId}
                className="absolute end-0 top-full z-40 mt-2 w-64 rounded-lg border border-border bg-popover p-2 shadow-lg"
              >
                <AccountMenu signedInAs={signedInAs} />
              </div>
            ) : null}
          </div>
        </header>
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8 print:p-0">{children}</main>
      </div>
    </div>
  );
}
