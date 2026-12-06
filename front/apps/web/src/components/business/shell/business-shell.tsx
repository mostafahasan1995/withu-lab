"use client";

import type { Locale } from "@withu/i18n";
import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  ChevronEndIcon,
  CloseIcon,
  GlobeIcon,
  LogoutIcon,
  MenuIcon,
} from "@/components/business/icons";
import { Link, usePathname } from "@/i18n/navigation";
import { logoutAction } from "@/lib/auth-actions";
import { addWizardPath } from "@/lib/business/properties";
import { currentPage } from "./nav";
import { BusinessSidebar, type BusinessWorkspace } from "./sidebar";

type Props = {
  children: React.ReactNode;
  workspace: BusinessWorkspace;
  /** "Signed in as …" line of the account menu. */
  signedInAs: string;
};

const menuRow =
  "flex h-10 w-full items-center gap-2 rounded-md px-3 text-sm text-foreground hover:bg-accent";

const iconButton =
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

/**
 * Frame of the business area, in the admin app's layout: sidebar at the start side on large
 * screens, a drawer below lg, and a top bar with the breadcrumb and the account menu.
 */
export function BusinessShell({ children, workspace, signedInAs }: Props) {
  const t = useTranslations("web.business.topbar");
  const tn = useTranslations("web.business.nav");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const pathname = usePathname();
  const page = currentPage(pathname);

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

  // The add wizard is a full page with its own top bar (design: no sidebar).
  if (pathname === addWizardPath) return <>{children}</>;

  return (
    <div className="flex min-h-dvh flex-1">
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 overflow-y-auto border-e border-border bg-card lg:block print:hidden">
        <BusinessSidebar workspace={workspace} />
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
            id="business-drawer"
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
            <BusinessSidebar
              workspace={workspace}
              onNavigate={() => setDrawerOpen(false)}
              footer={
                <div className="border-t border-border pt-3">
                  <AccountMenu signedInAs={signedInAs} />
                </div>
              }
            />
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[4.5rem] items-center gap-3 border-b border-border bg-card px-4 lg:px-6 print:hidden">
          <nav aria-label={t("breadcrumb")} className="min-w-0 flex-1">
            <ol className="flex items-center gap-2 text-sm">
              <li className="truncate font-bold text-foreground" aria-current="page">
                {tn(page?.key ?? "overview")}
              </li>
              <li aria-hidden="true">
                <ChevronEndIcon className="size-4 text-muted-foreground rtl:rotate-180" />
              </li>
              <li className="hidden truncate text-muted-foreground sm:block">{workspace.title}</li>
            </ol>
          </nav>

          <button
            type="button"
            className={cn(iconButton, "lg:hidden")}
            aria-label={t("openMenu")}
            aria-expanded={drawerOpen}
            aria-controls="business-drawer"
            onClick={() => setDrawerOpen(true)}
          >
            <MenuIcon className="size-5" />
          </button>
          <div className="relative hidden lg:block">
            <button
              type="button"
              className={iconButton}
              aria-label={t("accountMenu")}
              aria-expanded={accountOpen}
              aria-controls="business-account-menu"
              onClick={() => setAccountOpen((v) => !v)}
            >
              <MenuIcon className="size-5" />
            </button>
            {accountOpen ? (
              <div
                id="business-account-menu"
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
