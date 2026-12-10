import type { IconProps } from "@/components/business/icons";

/** Line icons of the HR pages, drawn like ../icons.tsx (24px grid, 1.75 stroke). */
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

/** Two people: the sidebar's human resources group. */
export const HrIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" />
    <path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.4 3.5 5.2" />
  </Icon>
);

/** A person with a plus: the add / edit employee dialog. */
export const UserPlusIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="10" cy="8" r="3.5" />
    <path d="M3.5 20c.6-3.6 3.2-5.5 6.5-5.5 1.6 0 3 .4 4.1 1.2M18.5 14v6M15.5 17h6" />
  </Icon>
);

/** A clock: the overtime rules and the time fields. */
export const ClockIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Icon>
);

/** A clock with a turning arrow: the delay rules. */
export const LateIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M20.5 12A8.5 8.5 0 1 1 12 3.5c2.6 0 4.9 1.2 6.5 3" />
    <path d="M19 3v4h-4M12 8v4l2.5 1.5" />
  </Icon>
);

/** A folder: the settings files. */
export const FolderIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h3.6l2 2h7.4a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
  </Icon>
);

/** A document with an upload arrow: the files drop zone. */
export const UploadFileIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M13.5 3.5H7A2 2 0 0 0 5 5.5v13a2 2 0 0 0 2 2h4M13.5 3.5 18 8v3M13.5 3.5V8H18" />
    <path d="M8 12h5M8 15.5h2.5" />
    <circle cx="17" cy="17.5" r="4" />
    <path d="M17 19.5v-4M15.3 17.2 17 15.5l1.7 1.7" />
  </Icon>
);

/** A file: a settings file without a preview (PDF). */
export const FileIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M13.5 3.5H7A2 2 0 0 0 5 5.5v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z" />
    <path d="M13.5 3.5V9H19M8.5 13h7M8.5 16.5h5" />
  </Icon>
);

/** An eye: show the password. */
export const EyeIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="2.75" />
  </Icon>
);

/** A crossed eye: hide the password. */
export const EyeOffIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M10.6 5.6c.5-.1.9-.1 1.4-.1 6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.4 3.2M6.6 6.7A16 16 0 0 0 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.3-1.1" />
    <path d="M9.9 10a2.75 2.75 0 0 0 3.9 3.9M3.5 3.5l17 17" />
  </Icon>
);

/** A calendar: the birth date field. */
export const DateIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
    <path d="M3.5 9.5h17M8 3v4M16 3v4" />
    <circle cx="16" cy="16" r="2.5" />
    <path d="M16 15v1.1l.7.5" strokeWidth={1.25} />
  </Icon>
);
