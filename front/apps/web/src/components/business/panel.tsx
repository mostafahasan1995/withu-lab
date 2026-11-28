import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { BookingStatus } from "@/lib/business/types";
import type { IconComponent } from "./icons";

/** White dashboard card with the design's 16px radius (as in the admin app). */
export function Panel({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm lg:p-6",
        className,
      )}
      {...props}
    />
  );
}

/** Title + subtitle of a panel, with an optional action at the end. */
export function PanelHeader({
  id,
  title,
  subtitle,
  action,
}: {
  id: string;
  title: string;
  subtitle: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 id={id} className="text-lg font-bold text-foreground">
          {title}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

/** Tones of the small icon squares and chips. Only semantic theme colours. */
export const tones = {
  primary: "bg-accent text-primary",
  success: "bg-success/10 text-success",
  attention: "bg-highlight/15 text-warning",
  info: "bg-info/10 text-info",
  danger: "bg-destructive/10 text-destructive",
} as const;
export type Tone = keyof typeof tones;

export function IconTile({
  icon: Icon,
  tone,
  flipInRtl,
}: {
  icon: IconComponent;
  tone: Tone;
  /** Mirror a directional icon in Arabic. */
  flipInRtl?: boolean;
}) {
  return (
    <span
      className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", tones[tone])}
    >
      <Icon className={cn("size-5", flipInRtl && "rtl:-scale-x-100")} />
    </span>
  );
}

const statusTone: Record<BookingStatus, Tone> = {
  accept: "success",
  pending: "attention",
  payment_pending: "info",
  cancel: "danger",
};

export function StatusPill({ status }: { status: BookingStatus }) {
  const t = useTranslations("web.business.status");
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-bold",
        tones[statusTone[status]],
      )}
    >
      {t(status)}
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
    </span>
  );
}

/** Marks a section whose numbers come from src/mocks (the backend has no data for it yet). */
export function SampleBadge() {
  const t = useTranslations("web.business");
  return (
    <span
      data-sample="true"
      className={cn(
        "inline-flex shrink-0 items-center rounded-md px-2 py-1 text-xs font-bold",
        tones.attention,
      )}
    >
      {t("sample")}
    </span>
  );
}

/** Guest initial in a small square. */
export function Avatar({ name }: { name: string }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-sm font-bold text-primary">
      {Array.from(name.trim())[0] ?? "?"}
    </span>
  );
}
