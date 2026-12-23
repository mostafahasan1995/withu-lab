/**
 * Pages of the business (property owner) area. Paths are without the locale prefix (the
 * next-intl Link adds /ar or /en). Every path here has a page under src/app/[locale]/business/.
 */
export const businessRoutes = {
  overview: "/business",
  bookings: "/business/bookings",
  properties: "/business/properties",
  terms: "/business/terms",
  contracts: "/business/contracts",
  // Pricing ("الأسعار") group of the sidebar (with pricesHref below).
  coupons: "/business/pricing/coupons",
  offers: "/business/pricing/offers",
  deals: "/business/pricing/deals",
  // Business calendar ("التقويم"), between the pricing group and the reviews group.
  calendar: "/business/calendar",
  // Reviews ("التقييمات") group and the customer list ("العملاء").
  unitReviews: "/business/reviews/units",
  facilityReviews: "/business/reviews/facility",
  experienceReviews: "/business/reviews/experiences",
  customers: "/business/customers",
  // Conversations inbox ("المحادثات", design A17): the top-bar chat icon and a nav entry.
  chat: "/business/chat",
} as const;

export type BusinessPageKey = keyof typeof businessRoutes;

/**
 * Human resources ("الموارد البشرية") group of the sidebar, in the design's order. Each section
 * has its own page under src/app/[locale]/business/hr/ (some are built on other branches).
 */
export const hrRoutes = {
  employees: "/business/hr/employees",
  bonuses: "/business/hr/bonuses",
  deductions: "/business/hr/deductions",
  attendance: "/business/hr/attendance",
  advances: "/business/hr/advances",
  insurance: "/business/hr/insurance",
  entitlements: "/business/hr/entitlements",
  salaries: "/business/hr/salaries",
  settings: "/business/hr/settings",
} as const;

export type HrPageKey = keyof typeof hrRoutes;

/**
 * Accounting ("المحاسبة") section of the sidebar, in the design's order. Journal entries sit in
 * the "القيود" group. Some pages are built on other branches.
 */
export const accountingRoutes = {
  // "القيود" group (A24). Easy journals (account -> account, A24 السهلة) are added here; manual
  // journals (balanced lines, A24 اليدوية) keep their existing `journalEntries` route and page.
  journalsEasy: "/business/accounting/journals/easy",
  journalEntries: "/business/accounting/journal-entries",
  purchases: "/business/accounting/purchases",
  custody: "/business/accounting/custody",
  suppliers: "/business/accounting/suppliers",
  costCenters: "/business/accounting/cost-centers",
  /** "اعدادات المحاسبة": documents, sale/return policy and payment-method accounts. */
  accountingSettings: "/business/accounting/settings",
} as const;

/**
 * Financial transactions ("المعاملات المالية") section of the sidebar. Account statements
 * ("كشف الحسابات") is the read-only report built here; its other pages are built on other branches.
 */
export const financialRoutes = {
  accountStatement: "/business/account-statement",
} as const;

/**
 * Financial transactions ("المعاملات المالية") section of the sidebar. Customer payments
 * ("المدفوعات"): the receipt vouchers the lessor collected from their customers.
 */
export const financeRoutes = {
  payments: "/business/finance/payments",
} as const;

/** E-invoicing ("الفواتير الالكترونية") section of the sidebar (pages built on another branch). */
export const eInvoicingRoutes = {
  eInvoices: "/business/e-invoices",
  bankAccounts: "/business/bank-accounts",
} as const;

/** Inventory ("المخزون") section: the inventory group's pages. */
export const inventoryRoutes = {
  warehouses: "/business/inventory/warehouses",
  /** The owner's products (list, add, edit, delete). */
  items: "/business/inventory/items",
  /** Product settings hub; its units, categories and brands lists are under it. */
  products: "/business/inventory/products",
  /** Stock counts ("الجرد"): list, create, detail / approve. */
  stocking: "/business/inventory/stocking",
} as const;

/** Account settings ("اعدادات الحساب") section of the sidebar (pages built on another branch). */
export const accountSettingsRoutes = {
  personal: "/business/settings/personal",
  security: "/business/settings/security",
  location: "/business/settings/location",
  branding: "/business/settings/branding",
  notifications: "/business/settings/notifications",
} as const;

export type SectionPageKey =
  | keyof typeof financialRoutes
  | keyof typeof accountingRoutes
  | keyof typeof financeRoutes
  | keyof typeof eInvoicingRoutes
  | keyof typeof inventoryRoutes
  | keyof typeof accountSettingsRoutes;

/** The page of one customer payment ("المدفوعات" details). */
export const paymentHref = (id: string) => `${financeRoutes.payments}/${encodeURIComponent(id)}`;

/** The price list, first page of the pricing group (its page is built on its own branch). */
export const pricesHref = "/business/pricing/prices";

/** The page of one booking (design 04). */
export const bookingHref = (id: string) => `${businessRoutes.bookings}/${encodeURIComponent(id)}`;

/** The "add booking" form (designs 05-07). */
export const newBookingHref = `${businessRoutes.bookings}/new`;

/** One conversation (the active thread of the two-pane inbox, design A17). */
export const bizChatHref = (id: string) => `${businessRoutes.chat}/${encodeURIComponent(id)}`;
