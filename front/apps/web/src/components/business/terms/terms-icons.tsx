import type { IconProps } from "@/components/business/icons";

/** Icons of the terms page and its text editor (same line style as ../icons.tsx). */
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

/** A page with lines and a check: the sidebar entry. */
export const TermsIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8L14 3.5Z" />
    <path d="M14 3.5V8h4.5M8.5 12h7M8.5 15.5h4" />
  </Icon>
);

export const SaveIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M5 4.5h11l3.5 3.5v11a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-13.5a1 1 0 0 1 .5-1Z" />
    <path d="M8 4.5v4h7v-4M8 20.5v-6h8v6" />
  </Icon>
);

export const UndoIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M9 7 5 11l4 4" />
    <path d="M5 11h9.5a4.5 4.5 0 0 1 0 9H12" />
  </Icon>
);

export const RedoIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m15 7 4 4-4 4" />
    <path d="M19 11H9.5a4.5 4.5 0 0 0 0 9H12" />
  </Icon>
);

export const CodeIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m9 7-5 5 5 5M15 7l5 5-5 5" />
  </Icon>
);

export const QuoteIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M10 7H6.5A1.5 1.5 0 0 0 5 8.5V12h5V7ZM10 12c0 3-1.5 4.5-4 5M19 7h-3.5A1.5 1.5 0 0 0 14 8.5V12h5V7ZM19 12c0 3-1.5 4.5-4 5" />
  </Icon>
);

export const BulletListIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M9.5 6.5h10M9.5 12h10M9.5 17.5h10" />
    <circle cx="5" cy="6.5" r="0.75" fill="currentColor" />
    <circle cx="5" cy="12" r="0.75" fill="currentColor" />
    <circle cx="5" cy="17.5" r="0.75" fill="currentColor" />
  </Icon>
);

export const OrderedListIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M10 6.5h9.5M10 12h9.5M10 17.5h9.5M4.5 5 6 4v5M4.5 14.5a1.5 1.5 0 1 1 2.5 1L4.5 19H7" />
  </Icon>
);

/** Lines with an arrow into the text: indent. Drawn for LTR; flip it in RTL. */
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

/** Text lines; `start` and `end` are drawn for LTR and flipped in RTL. */
export const AlignStartIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 6h16M4 10h10M4 14h16M4 18h10" />
  </Icon>
);

export const AlignCenterIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 6h16M7 10h10M4 14h16M7 18h10" />
  </Icon>
);

export const AlignEndIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 6h16M10 10h10M4 14h16M10 18h10" />
  </Icon>
);

export const AlignJustifyIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 6h16M4 10h16M4 14h16M4 18h16" />
  </Icon>
);

export const HighlightIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m8 16 4-11 4 11M9.5 12h5" />
    <path d="M5 20h14" strokeWidth={3} />
  </Icon>
);

export const ClearFormatIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M6 5h12M12 5l-3 14M15 15l5 5M20 15l-5 5" />
  </Icon>
);

export const ChevronDownIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m6 9 6 6 6-6" />
  </Icon>
);
