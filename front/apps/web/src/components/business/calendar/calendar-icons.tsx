import type { IconProps } from "@/components/business/icons";

/** Line icons of the calendar page, drawn like ../icons.tsx (1.75 stroke, currentColor). */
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

/** A month page with its days ("التقويم" in the sidebar). */
export const CalendarDaysIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="4" y="4.5" width="16" height="16" rx="2" />
    <path d="M8 3v3M16 3v3M4 9.5h16" />
    <circle cx="8.5" cy="13.5" r=".6" fill="currentColor" />
    <circle cx="12" cy="13.5" r=".6" fill="currentColor" />
    <circle cx="15.5" cy="13.5" r=".6" fill="currentColor" />
    <circle cx="8.5" cy="17" r=".6" fill="currentColor" />
    <circle cx="12" cy="17" r=".6" fill="currentColor" />
  </Icon>
);
