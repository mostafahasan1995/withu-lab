"use client";

import { Logo } from "@withu/theme/logo";
import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { ChevronEndIcon, HomeIcon } from "@/components/business/icons";
import { Link, usePathname } from "@/i18n/navigation";
import { ChevronDownIcon } from "@/components/business/contracts/contract-icons";
import {
  businessNav,
  businessRoutes,
  isActive,
  isNavGroup,
  isNavSection,
  type BusinessNavGroup,
} from "./nav";

/** The owner's workspace, shown as a card at the top of the sidebar. */
export type BusinessWorkspace = {
  title: string;
  subtitle: string;
  /** Letter shown in the square badge. */
  initial: string;
};

type Props = {
  workspace: BusinessWorkspace;
  /** Called after a nav link is followed (closes the mobile drawer). */
  onNavigate?: () => void;
  /** Extra content under the navigation (the account block in the mobile drawer). */
  footer?: React.ReactNode;
};

/** Sidebar body: logo, workspace card, navigation and a link back to the site. Desktop and drawer. */
export function BusinessSidebar({ workspace, onNavigate, footer }: Props) {
  const t = useTranslations("web.business.nav");
  const tc = useTranslations("common");
  const pathname = usePathname();

  return (
    <div className="flex min-h-full flex-col gap-6 px-4 pb-6 pt-7">
      <Link
        href={businessRoutes.overview}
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
        <ChevronEndIcon className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
      </div>

      <nav aria-label={t("label")} className="flex flex-col">
        <ul className="flex flex-col gap-1">
          {businessNav.map((entry) => {
            if (isNavSection(entry)) {
              return (
                <li
                  key={entry.key}
                  className="mt-3 border-t border-border px-3 pb-1 pt-5 text-xs font-bold text-muted-foreground"
                  data-nav-section={entry.key}
                >
                  {t(entry.key)}
                </li>
              );
            }
            if (isNavGroup(entry)) {
              return (
                <NavGroup
                  key={entry.key}
                  group={entry}
                  pathname={pathname}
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
                  <span className="flex-1 truncate">{t(entry.key)}</span>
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
  onNavigate,
}: {
  group: BusinessNavGroup;
  pathname: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations("web.business.nav");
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
          <span className="flex-1 truncate">{t(group.key)}</span>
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
                  <span className="truncate">{t(child.key)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </details>
    </li>
  );
}
