import type { IconProps } from "@/components/business/icons";

/** Line icons of the user dashboard that the business area has no match for. */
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

/** Three linked stops: "حجوزاتي" (the design's route icon). */
export const TripIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="7" cy="5.5" r="2" />
    <circle cx="17" cy="12" r="2" />
    <circle cx="7" cy="18.5" r="2" />
    <path d="M7 7.5v9M9 5.5h3a5 5 0 0 1 5 5v-.5M15 12h-3a5 5 0 0 0-5 5" />
  </Icon>
);

/** A person with a pen: "معلومات شخصية". */
export const PersonEditIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="10" cy="7.5" r="3.5" />
    <path d="M3.5 19.5a6.5 6.5 0 0 1 9.6-5.7M18.6 13.4l2 2-4.6 4.6h-2v-2z" />
  </Icon>
);

/** A speech bubble with dots: the chat button of the top bar. */
export const ChatIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 20.5a8.5 8.5 0 1 0-7.4-4.3L3.5 20.5l4.3-1.1A8.5 8.5 0 0 0 12 20.5z" />
    <path d="M8.5 12h.01M12 12h.01M15.5 12h.01" />
  </Icon>
);

/** A padlock: the password card. */
export const PadlockIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M9 15.5h.01M12 15.5h.01M15 15.5h.01" />
  </Icon>
);

/** An eye with a slash: hide a password. */
export const EyeOffIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M10.6 6.1A9.9 9.9 0 0 1 12 6c5 0 8.5 4.5 9.5 6a17 17 0 0 1-2.7 3.2M6.4 7.6A16 16 0 0 0 2.5 12c1 1.5 4.5 6 9.5 6a9.5 9.5 0 0 0 4.4-1.1" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3.5 3.5l17 17" />
  </Icon>
);

/** A heart: "المفضلة". */
export const HeartLineIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
  </Icon>
);
