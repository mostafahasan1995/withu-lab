"use client";

import { Logo } from "@withu/theme/logo";
import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ChevronDownIcon } from "@/components/business/contracts/contract-icons";
import { ChevronEndIcon, HomeIcon, type IconComponent } from "@/components/business/icons";
import { Link, usePathname } from "@/i18n/navigation";

/**
 * The sidebar body shared by the dashboards of the web app (business owner and ordinary user):
 * logo, workspace card, navigation (pages, groups and section headers) and a link back to the
 * site. Each dashboard passes its own entries and labels.
 */

/** The workspace shown as a card at the top of the sidebar. */
export type DashboardWorkspace = {
  title: string;
  subtitle: string;
  /** Letter shown in the square badge. */
  initial: string;
};

export type DashboardNavItem = { key: string; href: string; icon: IconComponent };
export type DashboardNavLink = { key: string; href: string };
export type DashboardNavGroup = {
  key: string;
  icon: IconComponent;
  children: readonly DashboardNavLink[];
};
export type DashboardNavSection = { key: string; section: true };
export type DashboardNavEntry = DashboardNavItem | DashboardNavGroup | DashboardNavSection;

export const isDashboardGroup = (entry: DashboardNavEntry): entry is DashboardNavGroup =>
  "children" in entry;

export const isDashboardSection = (entry: DashboardNavEntry): entry is DashboardNavSection =>
  "section" in entry;

export type DashboardSidebarProps = {
  workspace: DashboardWorkspace;
  entries: readonly DashboardNavEntry[];
  /** Where the logo goes (the dashboard's first page). */
  homeHref: string;
  /** Label of an entry, a group or a section. */
  labelOf: (key: string) => string;
  /** Accessible name of the navigation. */
  navLabel: string;
  /** True when `href` is the current page or a parent of it. */
  isActive: (pathname: string, href: string) => boolean;
  /** A chevron at the end of the workspace card (the business design has one). */
  cardChevron?: boolean;
  /** Called after a nav link is followed (closes the mobile drawer). */
  onNavigate?: () => void;
  /** Extra content under the navigation (the account block in the mobile drawer). */
  footer?: ReactNode;
};

/** Sidebar body: logo, workspace card, navigation and a link back to the site. Desktop and drawer. */
export function DashboardSidebar({
  workspace,
  entries,
  homeHref,
  labelOf,
  navLabel,
  isActive,
  cardChevron = true,
  onNavigate,
  footer,
}: DashboardSidebarProps) {
  const t = useTranslations("web.business.nav");
  const tc = useTranslations("common");
  const pathname = usePathname();

  return (
    <div className="flex min-h-full flex-col gap-6 px-4 pb-6 pt-7">
      <Link
        href={homeHref}
        onClick={onNavigate}
        className="flex justify-center"
        aria-label={tc("appName")}
      >
        <Logo title={tc("appName")} className="h-[1.875rem]" />
      </Link>

      <div
        className="flex w-full items-center gap-3 rounded-lg border border-border bg-card p-3"
        data-testid="workspace-card"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary text-base font-bold text-primary-foreground">
          {workspace.initial}
        </span>
        <span className="flex min-w-0 flex-1 flex-col text-start">
          <span className="truncate text-sm font-bold text-foreground">{workspace.title}</span>
          <span className="truncate text-xs text-muted-foreground">{workspace.subtitle}</span>
        </span>
        {cardChevron ? (
          <ChevronEndIcon className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
        ) : null}
      </div>

      <nav aria-label={navLabel} className="flex flex-col">
        <ul className="flex flex-col gap-1">
          {entries.map((entry) => {
            if (isDashboardSection(entry)) {
              return (
                <li
                  key={entry.key}
                  className="mt-3 border-t border-border px-3 pb-1 pt-5 text-xs font-bold text-muted-foreground"
                  data-nav-section={entry.key}
                >
                  {labelOf(entry.key)}
                </li>
              );
            }
            if (isDashboardGroup(entry)) {
              return (
                <NavGroup
                  key={entry.key}
                  group={entry}
                  pathname={pathname}
                  labelOf={labelOf}
                  isActive={isActive}
                  onNavigate={onNavigate}
                />
              );
            }
            const active = isActive(pathname, entry.href);
            const Icon = entry.icon;
            return (
              <li key={entry.key} className="relative">
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-1.5 -start-1 w-[0.1875rem] rounded-full bg-primary"
                  />
                ) : null}
                <Link
                  href={entry.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-(--duration-fast)",
                    active
                      ? "bg-accent font-bold text-primary"
                      : "font-medium text-foreground hover:bg-muted",
                  )}
                >
                  <Icon className="size-5 shrink-0" />
                  <span className="flex-1 truncate">{labelOf(entry.key)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto flex flex-col gap-3">
        {footer}
        <Link
          href="/"
          onClick={onNavigate}
          className="flex h-11 items-center gap-3 rounded-lg border border-border px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
        >
          <HomeIcon className="size-5 shrink-0 text-muted-foreground" />
          <span className="flex-1 truncate">{t("site")}</span>
        </Link>
      </div>
    </div>
  );
}

/**
 * A group of pages ("Pricing"): a <details> that works without JavaScript, open while one of
 * its pages is shown. Its pages are listed under it without icons, like the design.
 */
function NavGroup({
  group,
  pathname,
  labelOf,
  isActive,
  onNavigate,
}: {
  group: DashboardNavGroup;
  pathname: string;
  labelOf: (key: string) => string;
  isActive: (pathname: string, href: string) => boolean;
  onNavigate?: () => void;
}) {
  const open = group.children.some((child) => isActive(pathname, child.href));
  const Icon = group.icon;
  return (
    <li>
      <details open={open} className="group/nav" data-nav-group={group.key}>
        <summary
          className={cn(
            "flex h-11 cursor-pointer list-none items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-(--duration-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden",
            open
              ? "bg-accent font-bold text-primary"
              : "font-medium text-foreground hover:bg-muted",
          )}
        >
          <Icon className="size-5 shrink-0" />
          <span className="flex-1 truncate">{labelOf(group.key)}</span>
          <ChevronDownIcon className="size-4 shrink-0 transition-transform group-open/nav:rotate-180" />
        </summary>
        <ul className="mt-1 flex flex-col gap-1">
          {group.children.map((child) => {
            const active = isActive(pathname, child.href);
            return (
              <li key={child.key}>
                <Link
                  href={child.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-10 items-center rounded-lg ps-11 pe-3 text-sm transition-colors duration-(--duration-fast)",
                    active
                      ? "font-bold text-primary"
                      : "font-medium text-foreground hover:bg-muted",
                  )}
                >
                  <span className="truncate">{labelOf(child.key)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </details>
    </li>
  );
}
