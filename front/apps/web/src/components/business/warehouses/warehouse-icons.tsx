import type { IconProps } from "@/components/business/icons";

/** Line icons of the warehouses and account settings screens, drawn like ../icons.tsx (1.75 stroke). */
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

/** A warehouse building (empty list). */
export const WarehouseIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3.5 20.5V9l8.5-5 8.5 5v11.5" />
    <path d="M7 20.5v-8h10v8" />
    <path d="M7 15.5h10M7 18h10" />
  </Icon>
);

/** A box (products). */
export const BoxIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m12 3.5 8 4v9l-8 4-8-4v-9l8-4Z" />
    <path d="m4 7.5 8 4 8-4M12 11.5v9" />
  </Icon>
);

/** A receipt (invoices). */
export const ReceiptIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M6 3.5h12v17l-3-1.75-3 1.75-3-1.75-3 1.75v-17Z" />
    <path d="M9 8h6M9 11.5h6M9 15h3.5" />
  </Icon>
);

/** Lines of text ("تفاصيل"). */
export const DetailsIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 7h16M4 12h16M10 17h10" />
  </Icon>
);

/** A mobile phone (login by phone). */
export const MobileIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="6.5" y="3" width="11" height="18" rx="2.5" />
    <path d="M10.5 17.5h3" />
  </Icon>
);

/** A folder ("استعراض الملفات"). */
export const FolderIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-9.5Z" />
  </Icon>
);

/** A bell (notifications). */
export const BellIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15l1.5-2Z" />
    <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
  </Icon>
);

/** A switched-off power sign (deactivate the account). */
export const PowerIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 3.5v8" />
    <path d="M7 6.5a7 7 0 1 0 10 0" />
  </Icon>
);
