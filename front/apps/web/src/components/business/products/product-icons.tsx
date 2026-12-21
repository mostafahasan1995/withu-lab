import type { IconProps } from "@/components/business/icons";

/** Line icons of the products screen, drawn like ../icons.tsx (1.75 stroke). */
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

/** An eye (the row's "عرض" / details). */
export const EyeIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.75" />
  </Icon>
);

/** A tray with a down arrow (export). */
export const DownloadIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 3.5v10m0 0 3.5-3.5M12 13.5 8.5 10" />
    <path d="M4.5 15.5v3a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3" />
  </Icon>
);

/** A tray with an up arrow (import). */
export const UploadIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 13.5v-10m0 0L8.5 7M12 3.5 15.5 7" />
    <path d="M4.5 15.5v3a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3" />
  </Icon>
);

/** A price tag (prices section of the details modal). */
export const TagIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3.5 12.5V5a1.5 1.5 0 0 1 1.5-1.5h7.5L20.5 12 12 20.5 3.5 12.5Z" />
    <circle cx="8" cy="8" r="1.25" />
  </Icon>
);
