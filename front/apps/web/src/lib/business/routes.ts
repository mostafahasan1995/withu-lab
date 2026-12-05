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
  // Reviews ("التقييمات") group and the customer list ("العملاء").
  unitReviews: "/business/reviews/units",
  experienceReviews: "/business/reviews/experiences",
  customers: "/business/customers",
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

/** The price list, first page of the pricing group (its page is built on its own branch). */
export const pricesHref = "/business/pricing/prices";

/** The page of one booking (design 04). */
export const bookingHref = (id: string) => `${businessRoutes.bookings}/${encodeURIComponent(id)}`;

/** The "add booking" form (designs 05-07). */
export const newBookingHref = `${businessRoutes.bookings}/new`;
