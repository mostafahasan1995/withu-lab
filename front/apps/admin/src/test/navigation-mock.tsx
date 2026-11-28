import type { ComponentProps } from "react";

/** Stand-in for src/i18n/navigation.ts in tests (no Next.js router there). */
export const navigationState = { pathname: "/" };

export function Link({
  href,
  locale,
  scroll,
  ...props
}: ComponentProps<"a"> & { href: string; locale?: string; scroll?: boolean }) {
  void locale; // the real Link takes these; an <a> must not get them
  void scroll;
  return <a href={href} {...props} />;
}

export const usePathname = () => navigationState.pathname;

export const useRouter = () => ({ push: () => {}, replace: () => {}, refresh: () => {} });
