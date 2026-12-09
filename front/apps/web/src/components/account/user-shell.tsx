"use client";

import { cn } from "@withu/ui";
import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, type ReactNode } from "react";
import { SearchIcon } from "@/components/business/icons";
import { DashboardShell, shellIconButton } from "@/components/business/shell/dashboard-shell";
import { DashboardSidebar } from "@/components/business/shell/dashboard-sidebar";
import { BellIcon } from "@/components/business/shell/nav-icons";
import { Link } from "@/i18n/navigation";
import { accountRoutes } from "@/lib/account/routes";
import { SEARCH_MAX } from "@/lib/business/query";
import { ChatIcon } from "./account-icons";
import { accountNav, isAccountActive } from "./nav";

type Props = {
  children: ReactNode;
  /** "Signed in as …" line of the account menu. */
  signedInAs: string;
};

/**
 * Frame of the user dashboard ("مساحة الافراد"): the shared dashboard shell with the user's
 * sidebar, and the design's top bar: "لوحة التحكم", search (Ctrl K / Cmd K focuses it; it looks
 * in the user's bookings), notifications, chat and the menu button.
 */
export function UserShell({ children, signedInAs }: Props) {
  const t = useTranslations("web.userDashboard");
  const tn = useTranslations("web.userDashboard.nav");
  const locale = useLocale();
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

  return (
    <DashboardShell
      id="account"
      signedInAs={signedInAs}
      sidebar={(slot) => (
        <DashboardSidebar
          workspace={{
            title: t("workspace.title"),
            subtitle: t("workspace.subtitle"),
            initial: "W",
          }}
          entries={accountNav}
          homeHref={accountRoutes.bookings}
          labelOf={(key) => tn(key)}
          navLabel={tn("label")}
          isActive={isAccountActive}
          cardChevron={false}
          {...slot}
        />
      )}
      topbarStart={
        <p className="min-w-0 flex-1 truncate text-base font-bold text-foreground">
          {t("topbar.title")}
        </p>
      }
      topbarTools={
        <>
          <Form
            role="search"
            action={`/${locale}${accountRoutes.bookings}`}
            className="relative hidden w-[16.5rem] items-center md:flex"
            data-topbar-search="true"
          >
            <label htmlFor="account-search" className="sr-only">
              {t("topbar.searchLabel")}
            </label>
            <SearchIcon className="pointer-events-none absolute start-3 size-4 text-muted-foreground" />
            <input
              ref={search}
              id="account-search"
              type="search"
              name="q"
              maxLength={SEARCH_MAX}
              placeholder={t("topbar.searchPlaceholder")}
              className="h-11 w-full rounded-lg border border-border bg-card pe-16 ps-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <kbd className="pointer-events-none absolute end-2.5 rounded-sm border border-border bg-muted px-1.5 py-0.5 font-sans text-[0.625rem] text-muted-foreground">
              {t("topbar.searchShortcut")}
            </kbd>
          </Form>
          <Link
            href={accountRoutes.notifications}
            className={shellIconButton}
            aria-label={t("topbar.notifications")}
            data-topbar="notifications"
          >
            <BellIcon className="size-5" />
          </Link>
          <button
            type="button"
            aria-disabled="true"
            className={cn(shellIconButton, "cursor-default")}
            aria-label={t("topbar.chat")}
            data-topbar="chat"
          >
            <ChatIcon className="size-5" />
          </button>
        </>
      }
    >
      {children}
    </DashboardShell>
  );
}
