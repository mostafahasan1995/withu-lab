import { CalendarDaysIcon } from "@/components/business/calendar/calendar-icons";
import { ContractIcon } from "@/components/business/contracts/contract-icons";
import { CustomersIcon, StarIcon } from "@/components/business/customers/customer-icons";
import {
  BuildingIcon,
  CalendarIcon,
  GridIcon,
  WalletIcon,
  type IconComponent,
} from "@/components/business/icons";
import { HrIcon } from "@/components/business/hr/hr-icons";
import { PricingIcon } from "@/components/business/pricing/pricing-icons";
import { TermsIcon } from "@/components/business/terms/terms-icons";
import {
  accountingRoutes,
  accountSettingsRoutes,
  businessRoutes,
  eInvoicingRoutes,
  financeRoutes,
  financialRoutes,
  hrRoutes,
  inventoryRoutes,
  pricesHref,
  type BusinessPageKey,
  type HrPageKey,
  type SectionPageKey,
} from "@/lib/business/routes";
import {
  BankIcon,
  BellIcon,
  CartIcon,
  ChartIcon,
  ChatNavIcon,
  CostCenterIcon,
  CustodyIcon,
  JournalIcon,
  LockIcon,
  PinIcon,
  ReceiptIcon,
  SettingsGearIcon,
  StampIcon,
  SupplierIcon,
  UserIcon,
  WarehouseIcon,
} from "./nav-icons";

export { businessRoutes, type BusinessPageKey };

/** Label key of a page: a key under `web.business.nav`. */
export type NavPageKey =
  | BusinessPageKey
  | "prices"
  | HrNavKey
  | SectionPageKey
  /** "اشعارات" after the HR group (the design also lists it under account settings). */
  | "hrNotifications";

export type BusinessNavItem = { key: NavPageKey; href: string; icon: IconComponent };

/** Label keys of the HR pages (`hrEmployees`, `hrSettings`, ...). */
export type HrNavKey = `hr${Capitalize<HrPageKey>}`;

/** A page inside a group: the label key and the path. */
export type BusinessNavLink = { key: NavPageKey; href: string };

/** A sidebar group that opens to show its pages (e.g. "Pricing"). */
export type BusinessNavGroup = {
  key: "pricing" | "reviews" | "hr" | "journals" | "inventory";
  icon: IconComponent;
  children: readonly BusinessNavLink[];
};

/** A section header of the sidebar ("المحاسبة"): a divider and a small title above its pages. */
export type BusinessNavSection = {
  key:
    | "financialTransactionsSection"
    | "accountingSection"
    | "eInvoicingSection"
    | "inventorySection"
    | "accountSettingsSection";
  section: true;
};

export type BusinessNavEntry = BusinessNavItem | BusinessNavGroup | BusinessNavSection;

export const isNavGroup = (entry: BusinessNavEntry): entry is BusinessNavGroup =>
  "children" in entry;

export const isNavSection = (entry: BusinessNavEntry): entry is BusinessNavSection =>
  "section" in entry;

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
  { key: "calendar", href: businessRoutes.calendar, icon: CalendarDaysIcon },
  {
    key: "reviews",
    icon: StarIcon,
    children: [
      { key: "unitReviews", href: businessRoutes.unitReviews },
      { key: "facilityReviews", href: businessRoutes.facilityReviews },
    ],
  },
  { key: "customers", href: businessRoutes.customers, icon: CustomersIcon },
  { key: "chat", href: businessRoutes.chat, icon: ChatNavIcon },
  {
    key: "hr",
    icon: HrIcon,
    children: (Object.keys(hrRoutes) as HrPageKey[]).map((key) => ({
      key: `hr${key.charAt(0).toUpperCase()}${key.slice(1)}` as HrNavKey,
      href: hrRoutes[key],
    })),
  },
  // The design shows "اشعارات" here and again under account settings: both open one page.
  { key: "hrNotifications", href: accountSettingsRoutes.notifications, icon: BellIcon },
  // "المعاملات المالية": customer payments ("المدفوعات"). Account statement and the
  // receiving-methods pages of this design section are built on their own branches.
  { key: "financialTransactionsSection", section: true },
  { key: "accountStatement", href: financialRoutes.accountStatement, icon: ChartIcon },
  { key: "payments", href: financeRoutes.payments, icon: WalletIcon },
  { key: "accountingSection", section: true },
  {
    key: "journals",
    icon: JournalIcon,
    children: [
      { key: "journalsEasy", href: accountingRoutes.journalsEasy },
      { key: "journalEntries", href: accountingRoutes.journalEntries },
    ],
  },
  { key: "purchases", href: accountingRoutes.purchases, icon: CartIcon },
  { key: "custody", href: accountingRoutes.custody, icon: CustodyIcon },
  { key: "suppliers", href: accountingRoutes.suppliers, icon: SupplierIcon },
  { key: "costCenters", href: accountingRoutes.costCenters, icon: CostCenterIcon },
  { key: "accountingSettings", href: accountingRoutes.accountingSettings, icon: SettingsGearIcon },
  { key: "eInvoicingSection", section: true },
  { key: "eInvoices", href: eInvoicingRoutes.eInvoices, icon: ReceiptIcon },
  { key: "bankAccounts", href: eInvoicingRoutes.bankAccounts, icon: BankIcon },
  { key: "inventorySection", section: true },
  {
    key: "inventory",
    icon: WarehouseIcon,
    children: [
      { key: "warehouses", href: inventoryRoutes.warehouses },
      { key: "items", href: inventoryRoutes.items },
      { key: "products", href: inventoryRoutes.products },
      { key: "stocking", href: inventoryRoutes.stocking },
    ],
  },
  { key: "accountSettingsSection", section: true },
  { key: "personal", href: accountSettingsRoutes.personal, icon: UserIcon },
  { key: "security", href: accountSettingsRoutes.security, icon: LockIcon },
  { key: "location", href: accountSettingsRoutes.location, icon: PinIcon },
  { key: "branding", href: accountSettingsRoutes.branding, icon: StampIcon },
  { key: "notifications", href: accountSettingsRoutes.notifications, icon: BellIcon },
];

/** True when `href` is the current page or a parent section of it (the overview only matches itself). */
export function isActive(pathname: string, href: string): boolean {
  if (href === businessRoutes.overview) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The nav item of the current page (the deepest match, group pages included), for the breadcrumb. */
export function currentPage(pathname: string): BusinessNavLink | undefined {
  return businessNav
    .flatMap((entry) => (isNavSection(entry) ? [] : isNavGroup(entry) ? entry.children : [entry]))
    .filter((entry) => isActive(pathname, entry.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
}
