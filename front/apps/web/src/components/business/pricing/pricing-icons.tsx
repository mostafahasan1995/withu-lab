import type { IconProps } from "@/components/business/icons";

/** Line icons of the pricing pages, drawn like ../icons.tsx (24px grid, 1.75 stroke). */
function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

/** A banknote: the sidebar's pricing group. */
export const PricingIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="3" y="6" width="18" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M6.5 9.5v.01M17.5 14.5v.01" strokeWidth={2.5} />
  </Icon>
);

/** A ticket with a percent sign: coupons and offers (empty states, dialogs). */
export const CouponIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4Z" />
    <path d="m9.5 14.5 5-5M9.75 9.75h.01M14.25 14.25h.01" />
  </Icon>
);

/** A stopwatch: deals (their price runs until noon). */
export const DealIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="13.5" r="6.5" />
    <path d="M12 10.5v3l2 1.5M10 3.5h4M12 3.5V7" />
  </Icon>
);
