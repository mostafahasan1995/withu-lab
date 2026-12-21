import type { IconProps } from "@/components/business/icons";

/** Line icons of the customer payments details page. */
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

/** Two overlapping sheets: copy the transfer reference. */
export const CopyIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </Icon>
);

/** A tray with a down arrow: download the notification. */
export const DownloadIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 3.5v10m0 0 3.5-3.5M12 13.5 8.5 10" />
    <path d="M4.5 15.5v2a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-2" />
  </Icon>
);

/** A person: the paying customer ("الجهة"). */
export const PersonIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="8" r="3.25" />
    <path d="M5.5 19c.9-3 3.4-4.5 6.5-4.5s5.6 1.5 6.5 4.5" />
  </Icon>
);
