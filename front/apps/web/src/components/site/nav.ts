/**
 * Site links used by the header and the footer. Paths are without the locale prefix
 * (the next-intl Link adds /ar or /en).
 *
 * Update a path here and both header and footer follow.
 */
export const routes = {
  home: "/",
  stays: "/stays",
  /** Public host profile: `/hosts/<business user id>`. */
  hosts: "/hosts",
  stayTypes: "/stays",
  experiences: "/experiences",
  /** Chooser between the two sign-in forms (keeps `?next=`). */
  login: "/login",
  loginUser: "/login/user",
  /**
   * Business sign-in and service-provider sign-up are one flow: phone, code, then the business
   * dashboard, or the sign-up form for a phone without a business profile.
   */
  loginBusiness: "/login/business",
  account: "/account",
  myBookings: "/account/bookings",
  /** «اشترك كمزود خدمة»: a provider is a business account, so it starts the business flow. */
  becomeProvider: "/login/business",
  /** The flow's sign-up form (a signed-in business account without a profile). */
  providerSignup: "/register/provider",
  /** Contact us (form and contact details); the footer's help centre opens it. */
  contact: "/contact",
  helpCenter: "/contact",
  privacy: "/privacy",
  terms: "/terms",
} as const;

/** Header navigation, in reading order. Keys are messages under `web.nav`. */
export const mainNav = [
  { key: "home", href: routes.home },
  { key: "stays", href: routes.stays },
  { key: "experiences", href: routes.experiences },
] as const;

/** Footer link columns. Keys are messages under `web.footer`. */
export const footerColumns = [
  {
    title: "discover",
    links: [
      { key: "stayTypes", href: routes.stayTypes },
      { key: "stays", href: routes.stays },
      { key: "experiences", href: routes.experiences },
    ],
  },
  {
    title: "yourAccount",
    links: [
      { key: "signIn", href: routes.login },
      { key: "myBookings", href: routes.myBookings },
      { key: "joinAsProvider", href: routes.becomeProvider },
    ],
  },
  {
    title: "contact",
    links: [
      { key: "helpCenter", href: routes.helpCenter },
      { key: "privacy", href: routes.privacy },
      { key: "terms", href: routes.terms },
    ],
  },
] as const;

/**
 * Social accounts shown in the footer.
 * In RTL the list runs right to left, so Facebook ends up at the far end as in the designs.
 * TODO: the real account URLs are not known yet; until they are set, the icons are not links.
 */
export const socialLinks: ReadonlyArray<{
  key: "facebook" | "instagram" | "x" | "threads";
  href: string | null;
}> = [
  { key: "threads", href: null },
  { key: "x", href: null },
  { key: "instagram", href: null },
  { key: "facebook", href: null },
];

/** True when `href` is the current page or a parent section of it ("/" only matches itself). */
export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
