import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ChevronEndIcon } from "@/components/business/icons";
import { routes } from "@/components/site/nav";
import { outlineLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { HeartLineIcon } from "../account-icons";

/**
 * Pieces shared by the three «المفضلة» pages (design A08): the title with its back box, the
 * empty states and the error state.
 */

/** «رحلة الصيف» / «شوهدت مؤخراً»: the title, the back box after it, and the line under it. */
export function FavoritesTitle({
  title,
  subtitle,
  backHref,
  backLabel,
}: {
  title: string;
  subtitle: string;
  backHref: string;
  backLabel: string;
}) {
  return (
    <header className="flex flex-col gap-1.5">
      <div className="flex items-center gap-3">
        <h1
          className="min-w-0 truncate text-2xl font-extrabold text-foreground lg:text-3xl"
          data-page-title
        >
          {title}
        </h1>
        <Link
          href={backHref}
          aria-label={backLabel}
          data-back
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {/* Points back: to the start of the line (right in Arabic, left in English). */}
          <ChevronEndIcon className="size-4 ltr:rotate-180" />
        </Link>
      </div>
      <p className="text-sm text-muted-foreground" data-page-subtitle>
        {subtitle}
      </p>
    </header>
  );
}

/** Nothing to show yet: a heart tile, a title, a line and the next step. */
export function FavoritesEmpty({
  title,
  body,
  action,
  state,
  className,
}: {
  title: string;
  body: string;
  action?: ReactNode;
  state: string;
  className?: string;
}) {
  return (
    <section
      data-state={state}
      className={cn(
        "flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center",
        className,
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
        <HeartLineIcon className="size-6" />
      </span>
      <p className="font-bold text-foreground">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{body}</p>
      {action}
    </section>
  );
}

/** «تصفح الإقامات»: the stays page. */
export function BrowseStaysLink() {
  const t = useTranslations("web.favorites");
  return (
    <Link href={routes.stays} className={cn(outlineLink, "mt-1")} data-browse-stays>
      {t("browse")}
    </Link>
  );
}
