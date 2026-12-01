/**
 * Pages of the business (property owner) area. Paths are without the locale prefix (the
 * next-intl Link adds /ar or /en). Every path here has a page under src/app/[locale]/business/.
 */
export const businessRoutes = {
  overview: "/business",
  bookings: "/business/bookings",
  properties: "/business/properties",
  contracts: "/business/contracts",
} as const;

export type BusinessPageKey = keyof typeof businessRoutes;
