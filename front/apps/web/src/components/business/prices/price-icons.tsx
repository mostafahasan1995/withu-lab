import type { IconProps } from "@/components/business/icons";

/** Line icons of the price screens, drawn like ../icons.tsx (1.75 stroke, currentColor). */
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

/** Units count ("layers"). */
export const LayersIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m12 3 9 5-9 5-9-5 9-5Z" />
    <path d="m3 13 9 5 9-5" />
  </Icon>
);

/** Main prices ("coins"). */
export const CoinsIcon = (props: IconProps) => (
  <Icon {...props}>
    <ellipse cx="9" cy="7" rx="5.5" ry="2.5" />
    <path d="M3.5 7v4c0 1.4 2.5 2.5 5.5 2.5S14.5 12.4 14.5 11V7" />
    <path d="M9.5 16.4c.9.4 2.1.6 3.5.6 3 0 5.5-1.1 5.5-2.5v-4c0-1.2-1.8-2.2-4.2-2.4" />
    <path d="M18.5 14.5v3.5c0 1.4-2.5 2.5-5.5 2.5-1.6 0-3-.3-4-.8" />
  </Icon>
);

/** Promotion ("tag"). */
export const TagIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1a1 1 0 0 1 .7.3l7.4 7.4a1 1 0 0 1 0 1.4l-8.1 8.1a1 1 0 0 1-1.4 0l-7.4-7.4a1 1 0 0 1-.3-.7Z" />
    <circle cx="8.5" cy="8.5" r="1.5" />
  </Icon>
);

/** "Undo the changes". */
export const ResetIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5" />
    <path d="M4 4v4.5h4.5" />
  </Icon>
);

/** Price per day ("three columns"). */
export const ColumnsIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="4" y="5" width="4" height="14" rx="1" />
    <rect x="10" y="5" width="4" height="14" rx="1" />
    <rect x="16" y="5" width="4" height="14" rx="1" />
  </Icon>
);
