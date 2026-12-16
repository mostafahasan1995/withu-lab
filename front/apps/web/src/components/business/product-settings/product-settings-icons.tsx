import type { IconProps } from "@/components/business/icons";

/** Line icons of the product settings cards, drawn like ../icons.tsx (1.75 stroke). */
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

/** Units ("الوحدات"): a measured square with its four corner handles. */
export const UnitsIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M6.5 5h11M6.5 19h11M5 6.5v11M19 6.5v11" />
    <circle cx="5" cy="5" r="1.5" />
    <circle cx="19" cy="5" r="1.5" />
    <circle cx="5" cy="19" r="1.5" />
    <circle cx="19" cy="19" r="1.5" />
    <circle cx="12" cy="12" r="2.5" />
  </Icon>
);

/** Categories ("الفئات"): four tiles. */
export const CategoriesIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
    <circle cx="17.25" cy="7.25" r="3.25" />
    <circle cx="7.25" cy="17.25" r="3.25" />
    <rect x="14" y="14" width="6.5" height="6.5" rx="1.5" />
  </Icon>
);

/** Brands ("العلامات التجارية"): three linked circles. */
export const BrandsIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="6.5" r="3" />
    <circle cx="6.5" cy="16.5" r="3" />
    <circle cx="17.5" cy="16.5" r="3" />
  </Icon>
);
