"use client";

import { Logo } from "@withu/theme/logo";
import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { ChevronEndIcon } from "@/components/icons";
import { Link, usePathname } from "@/i18n/navigation";
import { adminNav, hasActiveChild, isActive, routes, type NavBadges, type NavItem } from "./nav";
import { WorkspaceSwitcher, type Workspace } from "./workspace-switcher";

type Props = {
  badges: NavBadges;
  workspaces: readonly Workspace[];
  currentWorkspace: string;
  /** Called after a nav link is followed (closes the mobile drawer). */
  onNavigate?: () => void;
  /** Extra content under the navigation (the account block in the mobile drawer). */
  footer?: React.ReactNode;
};

/** Sidebar body: logo, workspace card and the grouped navigation. Used on desktop and in the drawer. */
export function SidebarContent({
  badges,
  workspaces,
  currentWorkspace,
  onNavigate,
  footer,
}: Props) {
  const t = useTranslations("admin.nav");
  const tw = useTranslations("admin.workspace");
  const tc = useTranslations("common");
  const pathname = usePathname();

  return (
    <div className="flex min-h-full flex-col gap-6 px-4 pb-6 pt-7">
      <Link
        href={routes.dashboard}
        onClick={onNavigate}
        className="flex justify-center"
        aria-label={tc("appName")}
      >
        <Logo title={tc("appName")} className="h-[1.875rem]" />
      </Link>

      <WorkspaceSwitcher
        workspaces={workspaces}
        currentKey={currentWorkspace}
        label={tw("switch")}
      />

      <nav aria-label={t("label")} className="flex flex-col">
        {adminNav.map((group, index) => (
          <div
            key={group.key}
            className={cn(
              "flex flex-col gap-1 py-3", // The design has no line between the first two groups.
              index > 1 && "border-t border-border",
            )}
          >
            {group.title ? (
              <h2 className="px-3 pb-1 text-xs font-medium text-muted-foreground">
                {t(group.title)}
              </h2>
            ) : null}
            <ul className="flex flex-col gap-1">
              {group.items.map((entry) => {
                if (entry.children) {
                  return (
                    <NavParent
                      key={entry.key}
                      entry={entry}
                      pathname={pathname}
                      onNavigate={onNavigate}
                    />
                  );
                }
                const active = isActive(pathname, entry.href);
                const badge = badges[entry.key];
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
                      {badge ? (
                        <span
                          className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive/10 px-1.5 text-[0.6875rem] font-bold text-destructive"
                          aria-label={t("badge", { count: badge })}
                        >
                          {badge}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      {footer ? <div className="mt-auto">{footer}</div> : null}
    </div>
  );
}

/** Active-page bar at the start edge of a nav row. */
const activeBar = (
  <span
    aria-hidden="true"
    className="absolute inset-y-1.5 -start-1 w-[0.1875rem] rounded-full bg-primary"
  />
);

/**
 * An item with pages under it ("الإعدادات"): a <details> that works without JavaScript, open
 * while one of its pages is shown. Its pages are listed under it without icons, like the design.
 */
function NavParent({
  entry,
  pathname,
  onNavigate,
}: {
  entry: NavItem;
  pathname: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations("admin.nav");
  const open = hasActiveChild(pathname, entry) || isActive(pathname, entry.href);
  const Icon = entry.icon;
  return (
    <li className="relative">
      <details open={open} data-nav-parent={entry.key}>
        <summary
          className={cn(
            "relative flex h-11 cursor-pointer list-none items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-(--duration-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden",
            open
              ? "bg-accent font-bold text-primary"
              : "font-medium text-foreground hover:bg-muted",
          )}
        >
          {open ? activeBar : null}
          <Icon className="size-5 shrink-0" />
          <span className="flex-1 truncate">{t(entry.key)}</span>
          {/* Pointing down open or closed, like the design. */}
          <ChevronEndIcon className="size-4 shrink-0 rotate-90 text-muted-foreground" />
        </summary>
        <ul className="mt-1 flex flex-col gap-1">
          {entry.children?.map((child) => {
            const active = isActive(pathname, child.href);
            return (
              <li key={child.key}>
                <Link
                  href={child.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center rounded-lg ps-11 pe-3 text-sm transition-colors duration-(--duration-fast)",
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
