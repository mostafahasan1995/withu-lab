import { cn } from "@withu/ui";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { ArrowForwardIcon } from "./icons";

type Props = {
  /** Small orange line above the title (Latin capitals in the designs). */
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  /** "Explore all ..." link on the far side. */
  action?: { href: string; label: string };
  /** Extra controls on the far side (e.g. filter chips); replaces `action`. */
  aside?: ReactNode;
  id?: string;
  className?: string;
};

/** Title block of a page section: eyebrow, title, subtitle, and a link or controls opposite. */
export function SectionHeader({ eyebrow, title, subtitle, action, aside, id, className }: Props) {
  return (
    <div
      className={cn(
        "flex flex-col gap-5 md:flex-row md:items-end md:justify-between md:gap-10",
        className,
      )}
    >
      <div className="max-w-[47.5rem]">
        {eyebrow ? (
          <p
            lang="en"
            className="text-[0.6875rem] leading-4 font-bold tracking-[0.16em] text-highlight uppercase"
          >
            {eyebrow}
          </p>
        ) : null}
        <h2
          id={id}
          className="mt-2 text-[1.75rem] leading-tight font-bold text-foreground md:text-[2.5rem] md:leading-[1.2]"
        >
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-2 text-sm leading-6 text-muted-foreground md:text-[0.9375rem]">
            {subtitle}
          </p>
        ) : null}
      </div>
      {aside ??
        (action ? (
          <Link
            href={action.href}
            className="inline-flex shrink-0 items-center gap-1.5 self-start border-b border-primary/40 pb-1.5 text-sm font-bold text-primary transition-colors hover:border-primary md:self-auto"
          >
            {action.label}
            <ArrowForwardIcon className="size-3.5" />
          </Link>
        ) : null)}
    </div>
  );
}
