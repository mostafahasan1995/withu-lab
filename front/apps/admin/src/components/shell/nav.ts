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

/**
 * Pages of the "الإعدادات" group, in the design's order. Banners and footer are built here;
 * privacy, terms and contact-us are built on another branch (same paths). The contact form's
 * messages (no design) sit right after contact-us. `/settings` itself redirects to the banners.
 */
export const settingsRoutes = {
  banners: "/settings/banners",
  privacy: "/settings/privacy",
  terms: "/settings/terms",
  contactUs: "/settings/contact-us",
  contactMessages: "/settings/contact-messages",
  footer: "/settings/footer",
} as const;

export type SettingsPageKey = keyof typeof settingsRoutes;

/** Label key of a page under `admin.nav`. */
export type PageKey = keyof typeof routes | SettingsPageKey;

/** Live counters shown as a badge next to a nav item. */
export type NavBadges = Partial<Record<PageKey, number>>;

/** A page inside an expandable item: label key and path, no icon (like the design). */
export type NavChild = { key: PageKey; href: string };

/** A sidebar entry; with `children` it opens to list them (e.g. "الإعدادات"). */
export type NavItem = {
  key: PageKey;
  href: string;
  icon: IconComponent;
  children?: readonly NavChild[];
};

/** A titled block of the sidebar; `title: null` is a block without a heading. */
export type NavGroup = { key: string; title: string | null; items: readonly NavItem[] };

const item = (key: keyof typeof routes, icon: IconComponent): NavItem => ({
  key,
  href: routes[key],
  icon,
});

const settingsChildren: readonly NavChild[] = (
  Object.entries(settingsRoutes) as [SettingsPageKey, string][]
).map(([key, href]) => ({ key, href }));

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
      // The design puts "الإعدادات" right after "الوظائف", open on its pages.
      { ...item("settings", SettingsIcon), children: settingsChildren },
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
];

/** True when `href` is the current page or a parent section of it ("/" only matches itself). */
export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** True when one of the item's pages is the current page (its group then shows open). */
export function hasActiveChild(pathname: string, entry: NavItem): boolean {
  return entry.children?.some((child) => isActive(pathname, child.href)) ?? false;
}

/** Every page of the nav, the pages inside expandable items included. */
const allPages = (): NavChild[] =>
  adminNav.flatMap((group) => group.items.flatMap((entry) => [entry, ...(entry.children ?? [])]));

/** The nav page of the current page (the deepest match), for the breadcrumb. */
export function currentPage(pathname: string): NavChild | undefined {
  return allPages()
    .filter((entry) => isActive(pathname, entry.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/**
 * Breadcrumb of the current page, from the page to its sidebar item: ["banners", "settings"]
 * on /settings/banners, ["bookings"] on /bookings/42, [] off the nav.
 */
export function breadcrumbOf(pathname: string): PageKey[] {
  const page = currentPage(pathname);
  if (!page) return [];
  const parent = adminNav
    .flatMap((group) => group.items)
    .find((entry) => entry.children?.some((child) => child.href === page.href));
  return parent ? [page.key, parent.key] : [page.key];
}
