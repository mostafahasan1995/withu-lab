"use client";

import { useTranslations } from "next-intl";
import { DashboardSidebar, type DashboardWorkspace } from "./dashboard-sidebar";
import { businessNav, businessRoutes, isActive } from "./nav";

/** The owner's workspace, shown as a card at the top of the sidebar. */
export type BusinessWorkspace = DashboardWorkspace;

type Props = {
  workspace: BusinessWorkspace;
  /** Called after a nav link is followed (closes the mobile drawer). */
  onNavigate?: () => void;
  /** Extra content under the navigation (the account block in the mobile drawer). */
  footer?: React.ReactNode;
};

/** Sidebar body of the business area: logo, workspace card, navigation and a link back to the site. */
export function BusinessSidebar({ workspace, onNavigate, footer }: Props) {
  const t = useTranslations("web.business.nav");
  return (
    <DashboardSidebar
      workspace={workspace}
      entries={businessNav}
      homeHref={businessRoutes.overview}
      labelOf={(key) => t(key)}
      navLabel={t("label")}
      isActive={isActive}
      onNavigate={onNavigate}
      footer={footer}
    />
  );
}
