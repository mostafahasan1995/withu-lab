import type { SVGProps } from "react";

/** Line icons of the stay details page. They draw with currentColor, so tokens set the colour. */
type IconProps = SVGProps<SVGSVGElement>;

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

export const PinIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </Icon>
);

export const VideoIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="3" y="6" width="13" height="12" rx="2" />
    <path d="m16 10.5 5-3v9l-5-3" />
  </Icon>
);

const BedIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3 18v-6.5A1.5 1.5 0 0 1 4.5 10h15a1.5 1.5 0 0 1 1.5 1.5V18M3 15h18M5 10V7a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3" />
  </Icon>
);

const BathIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 12h16v2.5A4.5 4.5 0 0 1 15.5 19h-7A4.5 4.5 0 0 1 4 14.5zM6 12V5.5A1.5 1.5 0 0 1 9 5.5M7 19l-1 2M17 19l1 2" />
  </Icon>
);

const DoorIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="4" y="4" width="16" height="13" rx="2" />
    <path d="M8 8h8M12 8v5M9 17v3M15 17v3" />
  </Icon>
);

export const GuestIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 20a7 7 0 0 1 14 0" />
  </Icon>
);

export const PulseIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3 12h4l2-5 4 10 2-5h6" />
  </Icon>
);

export const FeatureIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 19h16M6 19v-6h12v6M8 13V8.5a4 4 0 0 1 8 0V13" />
  </Icon>
);

export const ShieldIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z" />
    <path d="m9 12 2 2 4-4" />
  </Icon>
);

export const MedalIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="15" r="5" />
    <path d="m8.5 11-3-8h4l2.5 5M15.5 11l3-8h-4L12 8" />
  </Icon>
);

export const RuleIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="5" y="3" width="14" height="18" rx="2" />
    <path d="M9 8h6M9 12h6M9 16h3" />
  </Icon>
);

export const ClockIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Icon>
);

export const KeyIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="8" cy="14" r="4" />
    <path d="m11 11 8-8M16 6l2 2M14 8l2 2" />
  </Icon>
);

export const TagIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" />
    <circle cx="8" cy="8" r="1.5" />
  </Icon>
);

export const PercentIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="m9 15 6-6" />
    <circle cx="9.5" cy="9.5" r=".8" />
    <circle cx="14.5" cy="14.5" r=".8" />
  </Icon>
);

export const WalletIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
    <path d="M4 7l11-3v3M16 13.5h.01" />
  </Icon>
);

export const BellIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 17h16M6 17a6 6 0 0 1 12 0M12 8V6M10 6h4" />
  </Icon>
);

export const FlagIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
  </Icon>
);

export const ChatIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.1A8 8 0 1 1 20 12z" />
  </Icon>
);

/** Icon of a main-info counter (bedrooms, beds, bathrooms ...) from its name. */
export function CountIcon({ name, ...props }: IconProps & { name: string }) {
  if (/bath|حمام|دورة/i.test(name)) return <BathIcon {...props} />;
  if (/^beds?$|سرير|أسر/i.test(name)) return <BedIcon {...props} />;
  return <DoorIcon {...props} />;
}
