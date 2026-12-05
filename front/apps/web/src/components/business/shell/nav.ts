import { ContractIcon } from "@/components/business/contracts/contract-icons";
import { CustomersIcon, StarIcon } from "@/components/business/customers/customer-icons";
import {
  BuildingIcon,
  CalendarIcon,
  GridIcon,
  type IconComponent,
} from "@/components/business/icons";
import { HrIcon } from "@/components/business/hr/hr-icons";
import { PricingIcon } from "@/components/business/pricing/pricing-icons";
import { TermsIcon } from "@/components/business/terms/terms-icons";
import {
  businessRoutes,
  hrRoutes,
  pricesHref,
  type BusinessPageKey,
  type HrPageKey,
} from "@/lib/business/routes";

export { businessRoutes, type BusinessPageKey };

export type BusinessNavItem = { key: BusinessPageKey; href: string; icon: IconComponent };

/** Label keys of the HR pages (`hrEmployees`, `hrSettings`, ...). */
export type HrNavKey = `hr${Capitalize<HrPageKey>}`;

/** A page inside a group: the label key and the path. */
export type BusinessNavLink = { key: BusinessPageKey | "prices" | HrNavKey; href: string };

/** A sidebar group that opens to show its pages (e.g. "Pricing"). */
export type BusinessNavGroup = {
  key: "pricing" | "reviews" | "hr";
  icon: IconComponent;
  children: readonly BusinessNavLink[];
};

export type BusinessNavEntry = BusinessNavItem | BusinessNavGroup;

export const isNavGroup = (entry: BusinessNavEntry): entry is BusinessNavGroup =>
  "children" in entry;

/** Sidebar navigation, in order. Labels are keys under `web.business.nav`. */
export const businessNav: readonly BusinessNavEntry[] = [
  { key: "overview", href: businessRoutes.overview, icon: GridIcon },
  { key: "bookings", href: businessRoutes.bookings, icon: CalendarIcon },
  { key: "properties", href: businessRoutes.properties, icon: BuildingIcon },
  { key: "terms", href: businessRoutes.terms, icon: TermsIcon },
  { key: "contracts", href: businessRoutes.contracts, icon: ContractIcon },
  {
    key: "pricing",
    icon: PricingIcon,
    children: [
      { key: "prices", href: pricesHref },
      { key: "coupons", href: businessRoutes.coupons },
      { key: "offers", href: businessRoutes.offers },
      { key: "deals", href: businessRoutes.deals },
    ],
  },
  {
    key: "reviews",
    icon: StarIcon,
    children: [
      { key: "unitReviews", href: businessRoutes.unitReviews },
      { key: "experienceReviews", href: businessRoutes.experienceReviews },
    ],
  },
  { key: "customers", href: businessRoutes.customers, icon: CustomersIcon },
  {
    key: "hr",
    icon: HrIcon,
    children: (Object.keys(hrRoutes) as HrPageKey[]).map((key) => ({
      key: `hr${key.charAt(0).toUpperCase()}${key.slice(1)}` as HrNavKey,
      href: hrRoutes[key],
    })),
  },
];

/** True when `href` is the current page or a parent section of it (the overview only matches itself). */
export function isActive(pathname: string, href: string): boolean {
  if (href === businessRoutes.overview) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The nav item of the current page (the deepest match, group pages included), for the breadcrumb. */
export function currentPage(pathname: string): BusinessNavLink | undefined {
  return businessNav
    .flatMap((entry) => (isNavGroup(entry) ? entry.children : [entry]))
    .filter((entry) => isActive(pathname, entry.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
}
