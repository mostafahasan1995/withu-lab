import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";

type Crumb = { label: string; href?: string };

/** Page title with its breadcrumb under it, and actions at the end (hidden in print). */
export function PageHeading({
  title,
  trail,
  actions,
}: {
  title: string;
  trail: Crumb[];
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4 print:hidden">
      <div className="flex min-w-0 flex-col gap-2">
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{title}</h1>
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
