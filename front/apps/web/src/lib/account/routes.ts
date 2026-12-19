/**
 * Pages of the ordinary user's dashboard ("مساحة الافراد"), under /[locale]/account. The design
 * has no overview page: /account opens the bookings.
 */
export const accountRoutes = {
  bookings: "/account/bookings",
  reviews: "/account/reviews",
  chat: "/account/chat",
  favorites: "/account/favorites",
  personal: "/account/settings/personal",
  security: "/account/settings/security",
  location: "/account/settings/location",
  notifications: "/account/settings/notifications",
} as const;

export type AccountPageKey = keyof typeof accountRoutes;

/** One booking (the printable details page). */
export const myBookingHref = (id: string) => `${accountRoutes.bookings}/${encodeURIComponent(id)}`;

/** One conversation (the active thread of the two-pane chat). */
export const myChatHref = (id: string) => `${accountRoutes.chat}/${encodeURIComponent(id)}`;
