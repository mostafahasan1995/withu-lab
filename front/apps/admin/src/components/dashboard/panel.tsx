import { cn } from "@withu/ui";
import type { ReactNode } from "react";
import type { IconComponent } from "@/components/icons";

/** White dashboard card with the design's 16px radius. */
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

export function IconTile({ icon: Icon, tone }: { icon: IconComponent; tone: Tone }) {
  return (
    <span
      className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", tones[tone])}
    >
      <Icon className="size-5" />
    </span>
  );
}
