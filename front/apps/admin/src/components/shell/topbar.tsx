"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { Fragment, useEffect, useRef } from "react";
import { BellIcon, ChevronEndIcon, MenuIcon, SearchIcon } from "@/components/icons";
import { usePathname } from "@/i18n/navigation";
import { breadcrumbOf } from "./nav";

type Props = {
  /** Title of the current workspace, shown after the page in the breadcrumb. */
  workspaceTitle: string;
  /** Opens the sidebar drawer (below lg). */
  onOpenDrawer: () => void;
  drawerOpen: boolean;
  /** Toggles the account menu (lg and up). */
  onToggleAccount: () => void;
  accountOpen: boolean;
  /** The account menu panel, placed under the menu button. */
  accountMenu: React.ReactNode;
};

const iconButton =
  "relative flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-accent";

/** Top bar: breadcrumb, search (Ctrl K / Cmd K focuses it), notifications and the menu button. */
export function Topbar({
  workspaceTitle,
  onOpenDrawer,
  drawerOpen,
  onToggleAccount,
  accountOpen,
  accountMenu,
}: Props) {
  const t = useTranslations("admin.topbar");
  const tn = useTranslations("admin.nav");
  const pathname = usePathname();
  // The page, then the item it sits under ("البنرات › الإعدادات"), then the workspace.
  const [page = "dashboard", ...parents] = breadcrumbOf(pathname);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const dot = (
    <span
      aria-hidden="true"
      className="absolute end-2.5 top-2.5 size-2 rounded-full border-2 border-card bg-highlight"
    />
  );

  return (
    <header className="sticky top-0 z-30 flex h-[4.5rem] items-center gap-3 border-b border-border bg-card px-4 lg:px-6">
      <nav aria-label={t("breadcrumb")} className="min-w-0 flex-1">
        <ol className="flex items-center gap-2 text-sm">
          <li className="truncate font-bold text-foreground" aria-current="page">
            {tn(page)}
          </li>
          {parents.map((parent) => (
            <Fragment key={parent}>
              <li aria-hidden="true">
                <ChevronEndIcon className="size-4 text-muted-foreground rtl:rotate-180" />
              </li>
              <li className="truncate text-muted-foreground">{tn(parent)}</li>
            </Fragment>
          ))}
          <li aria-hidden="true">
            <ChevronEndIcon className="size-4 text-muted-foreground rtl:rotate-180" />
          </li>
          <li className="hidden truncate text-muted-foreground sm:block">{workspaceTitle}</li>
        </ol>
      </nav>

      <form
        role="search"
        className="relative hidden w-72 items-center md:flex"
        onSubmit={(event) => {
          // TODO: the backend has no global search route yet; wire it with the bookings page.
          event.preventDefault();
        }}
      >
        <label htmlFor="admin-search" className="sr-only">
          {t("searchLabel")}
        </label>
        <SearchIcon className="pointer-events-none absolute start-3 size-4 text-muted-foreground" />
        <input
          ref={search}
          id="admin-search"
          type="search"
          name="q"
          placeholder={t("searchPlaceholder")}
          className="h-11 w-full rounded-lg border border-border bg-card pe-16 ps-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <kbd className="pointer-events-none absolute end-2.5 rounded-sm border border-border bg-muted px-1.5 py-0.5 font-sans text-[0.625rem] text-muted-foreground">
          {t("searchShortcut")}
        </kbd>
      </form>

      <button type="button" className={iconButton} aria-label={t("notifications")}>
        <BellIcon className="size-5" />
        {dot}
      </button>
      <button type="button" className={iconButton} aria-label={t("alerts")}>
        <BellIcon className="size-5" />
        {dot}
      </button>

      <button
        type="button"
        className={cn(iconButton, "lg:hidden")}
        aria-label={t("openMenu")}
        aria-expanded={drawerOpen}
        aria-controls="admin-drawer"
        onClick={onOpenDrawer}
      >
        <MenuIcon className="size-5" />
      </button>
      <div className="relative hidden lg:block">
        <button
          type="button"
          className={iconButton}
          aria-label={t("accountMenu")}
          aria-expanded={accountOpen}
          aria-controls="admin-account-menu"
          onClick={onToggleAccount}
        >
          <MenuIcon className="size-5" />
        </button>
        {accountOpen ? (
          <div
            id="admin-account-menu"
            className="absolute end-0 top-full z-40 mt-2 w-64 rounded-lg border border-border bg-popover p-2 shadow-lg"
          >
            {accountMenu}
          </div>
        ) : null}
      </div>
    </header>
  );
}
