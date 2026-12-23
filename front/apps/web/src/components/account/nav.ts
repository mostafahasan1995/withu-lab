import { StarIcon } from "@/components/business/customers/customer-icons";
import type { DashboardNavEntry } from "@/components/business/shell/dashboard-sidebar";
import { BellIcon, LockIcon, PinIcon } from "@/components/business/shell/nav-icons";
import { accountRoutes, type AccountPageKey } from "@/lib/account/routes";
import { HeartLineIcon, PersonEditIcon, TripIcon } from "./account-icons";

/**
 * Sidebar of the user dashboard, in the design's order. Labels are keys under
 * `web.userDashboard.nav`.
 */
export const accountNav: readonly DashboardNavEntry[] = [
  { key: "bookings", href: accountRoutes.bookings, icon: TripIcon },
  { key: "reviews", href: accountRoutes.reviews, icon: StarIcon },
  { key: "favorites", href: accountRoutes.favorites, icon: HeartLineIcon },
  { key: "settingsSection", section: true },
  { key: "personal", href: accountRoutes.personal, icon: PersonEditIcon },
  { key: "security", href: accountRoutes.security, icon: LockIcon },
  { key: "location", href: accountRoutes.location, icon: PinIcon },
  { key: "notifications", href: accountRoutes.notifications, icon: BellIcon },
];

/** True when `href` is the current page or a parent of it. */
export function isAccountActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The page key of a path, for the document title and tests. */
export function accountPageOf(pathname: string): AccountPageKey | null {
  const match = (Object.entries(accountRoutes) as [AccountPageKey, string][]).find(([, href]) =>
    isAccountActive(pathname, href),
  );
  return match ? match[0] : null;
}
