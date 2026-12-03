import type { IconProps } from "@/components/business/icons";

/**
 * Line icons of the contracts pages and the contract editor toolbar, drawn like
 * ../icons.tsx (24px grid, 1.75 stroke, currentColor).
 */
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

/** A page with lines and a seal: the sidebar entry. */
export const ContractIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M18.5 11V5.5A1.5 1.5 0 0 0 17 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H12" />
    <path d="M8.5 8h6.5M8.5 11.5h6.5M8.5 15h3" />
    <circle cx="16.5" cy="16" r="2.5" />
    <path d="m15.25 18.2-.75 2.8 2-1 2 1-.75-2.8" />
  </Icon>
);

export const KebabIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 5.5h.01M12 12h.01M12 18.5h.01" strokeWidth={3} />
  </Icon>
);

export const TrashIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4.5 7h15M10 11v6M14 11v6M6 7l1 12a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 17 19l1-12M9 7V4.5h6V7" />
  </Icon>
);

export const ColumnsIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <path d="M9.25 4.5v15M14.75 4.5v15" />
  </Icon>
);

export const ChevronDownIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m6 9 6 6 6-6" />
  </Icon>
);

export const CheckIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icon>
);

export const SaveIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M5.5 4h10L20 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-13A1.5 1.5 0 0 1 5.5 4Z" />
    <path d="M8 4v4.5h7V4M8 20v-6h8v6" />
  </Icon>
);

export const ResetIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9" />
    <path d="M4.5 4.5V9H9" />
  </Icon>
);

/* ---------- editor toolbar ---------- */

export const UndoIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M9 14 4.5 9.5 9 5" />
    <path d="M4.5 9.5H15a4.5 4.5 0 0 1 0 9h-3" />
  </Icon>
);

export const RedoIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m15 14 4.5-4.5L15 5" />
    <path d="M19.5 9.5H9a4.5 4.5 0 0 0 0 9h3" />
  </Icon>
);

export const BoldIcon = (props: IconProps) => (
  <Icon {...props} strokeWidth={2.25}>
    <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" />
  </Icon>
);

export const ItalicIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M10.5 5H17M7 19h6.5M14 5l-4 14" />
  </Icon>
);

export const UnderlineIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M7 4.5V11a5 5 0 0 0 10 0V4.5M5.5 20h13" />
  </Icon>
);

export const StrikeIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4.5 12h15M16 7.5c-.6-1.6-2.2-2.5-4-2.5-2.5 0-4 1.3-4 3 0 1.2.7 2.1 2 2.6M8 16.5c.6 1.6 2.2 2.5 4 2.5 2.5 0 4-1.3 4-3 0-.6-.2-1.1-.5-1.6" />
  </Icon>
);

export const CodeIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m8.5 7.5-4.5 4.5 4.5 4.5M15.5 7.5l4.5 4.5-4.5 4.5M13.5 5.5l-3 13" />
  </Icon>
);

export const QuoteIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M5 11h4v5.5H5zM5 11c0-3 1.5-4.5 4-5M14 11h4v5.5h-4zM14 11c0-3 1.5-4.5 4-5" />
  </Icon>
);

export const BulletListIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M9.5 6.5h10M9.5 12h10M9.5 17.5h10M5 6.5h.01M5 12h.01M5 17.5h.01" />
  </Icon>
);

export const NumberListIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M10 6.5h9.5M10 12h9.5M10 17.5h9.5M4.5 5 6 4v5M4.5 14.5a1.5 1.5 0 0 1 3 .3c0 1-3 2.2-3 3.7h3" />
  </Icon>
);

/** Indent: lines moved towards the reading end. Drawn for LTR; flip it in RTL. */
export const IndentIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 5h16M11 10h9M11 14h9M4 19h16M4 9.5 7 12l-3 2.5" />
  </Icon>
);

export const OutdentIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 5h16M11 10h9M11 14h9M4 19h16M7 9.5 4 12l3 2.5" />
  </Icon>
);

export const AlignLeftIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 6h16M4 10h10M4 14h16M4 18h10" />
  </Icon>
);

export const AlignCenterIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 6h16M7 10h10M4 14h16M7 18h10" />
  </Icon>
);

export const AlignRightIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 6h16M10 10h10M4 14h16M10 18h10" />
  </Icon>
);

export const AlignJustifyIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 6h16M4 10h16M4 14h16M4 18h16" />
  </Icon>
);

export const SubscriptIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m4 6 8 10M12 6l-8 10M16.5 15.5a1.75 1.75 0 0 1 3.5.2c0 1.2-3.5 2.3-3.5 3.8H20" />
  </Icon>
);

export const SuperscriptIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m4 8 8 10M12 8l-8 10M16.5 5.5a1.75 1.75 0 0 1 3.5.2c0 1.2-3.5 2.3-3.5 3.8H20" />
  </Icon>
);

/** "A" over a bar: the bar shows the current text colour (see the editor). */
export const TextColorIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m6.5 16 5.5-12 5.5 12M8.5 11.5h7" />
  </Icon>
);

export const HighlightIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m9 14.5-2 2 2.5 2.5 2-2M9 14.5l7.5-9.5 3 3-9.5 9.5M9 14.5l3 3M4 20.5h7" />
  </Icon>
);

export const ClearFormatIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M6 5h12M12 5l-3.5 14M15 15l5 5M20 15l-5 5" />
  </Icon>
);
