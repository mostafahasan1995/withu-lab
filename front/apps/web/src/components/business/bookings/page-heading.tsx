import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";

type Crumb = { label: string; href?: string };

/** Page title with its breadcrumb under it (designs 00-07), and actions at the end. */
export function PageHeading({
  title,
  trail,
  actions,
  back,
}: {
  title: string;
  trail: Crumb[];
  actions?: ReactNode;
  /** A back button before the title (the add form). */
  back?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4 print:hidden">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex items-center gap-3">
          {back}
          <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{title}</h1>
        </div>
        <nav aria-label={title}>
          <ol className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {trail.map((crumb, i) => (
              <li key={crumb.label} className="flex items-center gap-2">
                {i > 0 ? (
                  <span aria-hidden="true" className="size-1 rounded-full bg-muted-foreground" />
                ) : null}
                {crumb.href ? (
                  <Link href={crumb.href} className="hover:text-foreground">
                    {crumb.label}
                  </Link>
                ) : (
                  <span aria-current={i === trail.length - 1 ? "page" : undefined}>
                    {crumb.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
