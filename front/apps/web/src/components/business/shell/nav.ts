import { ContractIcon } from "@/components/business/contracts/contract-icons";
import {
  BuildingIcon,
  CalendarIcon,
  GridIcon,
  type IconComponent,
} from "@/components/business/icons";
import { TermsIcon } from "@/components/business/terms/terms-icons";
import { businessRoutes, type BusinessPageKey } from "@/lib/business/routes";

export { businessRoutes, type BusinessPageKey };

export type BusinessNavItem = { key: BusinessPageKey; href: string; icon: IconComponent };

/** Sidebar navigation, in order. Labels are keys under `web.business.nav`. */
export const businessNav: readonly BusinessNavItem[] = [
  { key: "overview", href: businessRoutes.overview, icon: GridIcon },
  { key: "bookings", href: businessRoutes.bookings, icon: CalendarIcon },
  { key: "properties", href: businessRoutes.properties, icon: BuildingIcon },
  { key: "terms", href: businessRoutes.terms, icon: TermsIcon },
  { key: "contracts", href: businessRoutes.contracts, icon: ContractIcon },
];

/** True when `href` is the current page or a parent section of it (the overview only matches itself). */
export function isActive(pathname: string, href: string): boolean {
  if (href === businessRoutes.overview) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The nav item of the current page (the deepest match), for the breadcrumb. */
export function currentPage(pathname: string): BusinessNavItem | undefined {
  return businessNav
    .filter((entry) => isActive(pathname, entry.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
}
