import {
  BriefcaseIcon,
  BuildingIcon,
  CalendarIcon,
  ChartBarsIcon,
  GridIcon,
  ListIcon,
  ReceiptIcon,
  SettingsIcon,
  SparkleIcon,
  UsersIcon,
  WalletIcon,
  type IconComponent,
} from "@/components/icons";

/**
 * Admin pages. Paths are without the locale prefix (the next-intl Link adds /ar or /en).
 * Every path here has a page under src/app/[locale]/(app)/.
 */
export const routes = {
  dashboard: "/",
  properties: "/properties",
  bookings: "/bookings",
  amenities: "/amenities",
  customers: "/customers",
  employees: "/employees",
  warehouse: "/warehouse",
  references: "/references",
  statements: "/statements",
  payments: "/payments",
  invoices: "/invoices",
  settings: "/settings",
} as const;

export type PageKey = keyof typeof routes;

/** Live counters shown as a badge next to a nav item. */
export type NavBadges = Partial<Record<PageKey, number>>;

export type NavItem = { key: PageKey; href: string; icon: IconComponent };

/** A titled block of the sidebar; `title: null` is a block without a heading. */
export type NavGroup = { key: string; title: string | null; items: readonly NavItem[] };

const item = (key: PageKey, icon: IconComponent): NavItem => ({ key, href: routes[key], icon });

/** Sidebar navigation, in the order of the design. Titles and labels are keys under `admin.nav`. */
export const adminNav: readonly NavGroup[] = [
  { key: "overview", title: "groups.overview", items: [item("dashboard", GridIcon)] },
  {
    key: "stays",
    title: "groups.stays",
    items: [
      item("properties", BuildingIcon),
      item("bookings", CalendarIcon),
      item("amenities", SparkleIcon),
      item("customers", UsersIcon),
    ],
  },
  {
    key: "operations",
    title: "groups.operations",
    items: [
      item("employees", BriefcaseIcon),
      item("warehouse", ListIcon),
      item("references", ListIcon),
    ],
  },
  {
    key: "finance",
    title: "groups.finance",
    items: [
      item("statements", ChartBarsIcon),
      item("payments", WalletIcon),
      item("invoices", ReceiptIcon),
    ],
  },
  { key: "system", title: null, items: [item("settings", SettingsIcon)] },
];

/** True when `href` is the current page or a parent section of it ("/" only matches itself). */
export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The nav item of the current page (the deepest match), for the breadcrumb. */
export function currentPage(pathname: string): NavItem | undefined {
  return adminNav
    .flatMap((group) => group.items)
    .filter((entry) => isActive(pathname, entry.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
}
