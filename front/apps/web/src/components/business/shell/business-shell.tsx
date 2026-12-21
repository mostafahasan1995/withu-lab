"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { ChevronEndIcon } from "@/components/business/icons";
import { Link, usePathname } from "@/i18n/navigation";
import { addWizardPath } from "@/lib/business/properties";
import { businessRoutes } from "@/lib/business/routes";
import { DashboardShell, shellIconButton } from "./dashboard-shell";
import { ChatNavIcon } from "./nav-icons";
import { currentPage, isActive } from "./nav";
import { BusinessSidebar, type BusinessWorkspace } from "./sidebar";

type Props = {
  children: React.ReactNode;
  workspace: BusinessWorkspace;
  /** "Signed in as …" line of the account menu. */
  signedInAs: string;
};

/**
 * Frame of the business area (./dashboard-shell.tsx): the business sidebar, and a top bar with
 * the breadcrumb and the account menu.
 */
export function BusinessShell({ children, workspace, signedInAs }: Props) {
  const t = useTranslations("web.business.topbar");
  const tn = useTranslations("web.business.nav");
  const pathname = usePathname();
  const page = currentPage(pathname);
  const chatActive = isActive(pathname, businessRoutes.chat);

  // The add wizard is a full page with its own top bar (design: no sidebar).
  if (pathname === addWizardPath) return <>{children}</>;

  return (
    <DashboardShell
      id="business"
      signedInAs={signedInAs}
      sidebar={(slot) => <BusinessSidebar workspace={workspace} {...slot} />}
      topbarTools={
        <Link
          href={businessRoutes.chat}
          aria-label={tn("chat")}
          aria-current={chatActive ? "page" : undefined}
          className={cn(
            shellIconButton,
            chatActive && "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
          )}
        >
          <ChatNavIcon className="size-5" />
        </Link>
      }
      topbarStart={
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
      }
    >
      {children}
    </DashboardShell>
  );
}
