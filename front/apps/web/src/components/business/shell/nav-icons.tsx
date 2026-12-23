import type { IconProps } from "@/components/business/icons";

/** Line icons of the sidebar's accounting, e-invoicing, inventory and account sections. */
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

/** A bar chart: the financial transactions group and account statements ("كشف الحسابات"). */
export const ChartIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4.5 20.5V3.5M4.5 20.5h16" />
    <path d="M8.5 17V11M12.5 17V7.5M16.5 17v-4" />
  </Icon>
);

/** A sheet with a pen: journal entries ("القيود"). */
export const JournalIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M18.5 10V6.5a2 2 0 0 0-2-2h-9a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2H11" />
    <path d="M9 9h6M9 12.5h3M17.8 13.2l2 2-4.3 4.3h-2v-2z" />
  </Icon>
);

/** A shopping cart: purchases. */
export const CartIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3.5 4.5h2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.3h7.7a1.5 1.5 0 0 0 1.5-1.2l1.2-6.3H6.6" />
    <circle cx="9.5" cy="19.5" r="1" />
    <circle cx="17" cy="19.5" r="1" />
  </Icon>
);

/** A clipboard with a pen: custody ("العهدة"). */
export const CustodyIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="4.5" y="4.5" width="13" height="16" rx="2" />
    <path d="M8.5 9h5M8.5 12.5h3M20 9.5l-6.5 6.5-.5 2.5 2.5-.5L22 11.5" />
  </Icon>
);

/** A person in a square: suppliers. */
export const SupplierIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
    <circle cx="12" cy="10" r="2.75" />
    <path d="M7.5 18c.8-2 2.4-3 4.5-3s3.7 1 4.5 3" />
  </Icon>
);

/** Stacked squares: cost centers ("مراكز التكلفة"). */
export const CostCenterIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 3 20 7l-8 4-8-4z" />
    <path d="M4 12l8 4 8-4M4 16.5l8 4 8-4" />
  </Icon>
);

/** A gear: accounting settings ("اعدادات المحاسبة"). */
export const SettingsGearIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.5l1.3 2.4 2.7-.5.4 2.7 2.4 1.3-1 2.6 1 2.6-2.4 1.3-.4 2.7-2.7-.5L12 21.5l-1.3-2.4-2.7.5-.4-2.7L5.2 15.6l1-2.6-1-2.6 2.4-1.3.4-2.7 2.7.5z" />
  </Icon>
);

/** A receipt with lines: e-invoices. */
export const ReceiptIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M5.5 3.5h10l3 3v14h-13z" />
    <path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" />
  </Icon>
);

/** A bank building: bank accounts. */
export const BankIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3.5 9.5 12 4.5l8.5 5zM5.5 10v7M9.5 10v7M14.5 10v7M18.5 10v7M3.5 20h17" />
  </Icon>
);

/** A warehouse: the inventory group. */
export const WarehouseIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3.5 20V9l8.5-5 8.5 5v11" />
    <path d="M7 20v-8h10v8M7 15h10M7 17.5h10" />
  </Icon>
);

/** A person: personal information. */
export const UserIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="8" r="3.75" />
    <path d="M5 19.5c.9-3.3 3.5-5 7-5s6.1 1.7 7 5" />
  </Icon>
);

/** A padlock: login and security. */
export const LockIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2" />
  </Icon>
);

/** A map pin: site information. */
export const PinIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
    <circle cx="12" cy="10" r="2.25" />
  </Icon>
);

/** A stamp: the stamp and logo page. */
export const StampIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M9.5 13.5 8.8 9a3.2 3.2 0 1 1 6.4 0l-.7 4.5" />
    <path d="M4.5 16.5a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v1h-15zM6.5 20.5h11" />
  </Icon>
);

/** A bell: notifications. */
export const BellIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
  </Icon>
);

/** A speech bubble: the conversations inbox ("المحادثات", design A17). */
export const ChatNavIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 20.5a8.5 8.5 0 1 0-7.4-4.3L3.5 20.5l4.3-1.1A8.5 8.5 0 0 0 12 20.5z" />
    <path d="M8.5 12h.01M12 12h.01M15.5 12h.01" />
  </Icon>
);
