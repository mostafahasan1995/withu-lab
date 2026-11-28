"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { ChevronEndIcon, ChevronStartIcon } from "@/components/site/icons";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";

/** Page numbers to show: first, last, and the current one with a neighbour each side. */
export function pageItems(page: number, count: number): Array<number | "gap"> {
  const wanted = new Set([1, count, page - 1, page, page + 1].filter((p) => p >= 1 && p <= count));
  const sorted = [...wanted].sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - (sorted[i - 1] as number) > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

const cell =
  "flex size-11 items-center justify-center rounded-xl border text-sm font-bold transition-colors duration-(--duration-fast)";

/** Numbered pages as plain links (work without JavaScript; the server renders each page). */
export function Pagination({
  page,
  count,
  hrefOf,
  className,
}: {
  page: number;
  count: number;
  hrefOf: (page: number) => string;
  className?: string;
}) {
  const t = useTranslations("web.stays.pagination");
  if (count <= 1) return null;
  const arrow = (target: number, label: string, icon: ReactNode) =>
    target >= 1 && target <= count ? (
      <Link
        href={hrefOf(target)}
        scroll={false}
        aria-label={label}
        title={label}
        className={cn(cell, "border-border bg-card hover:border-border-strong hover:text-primary")}
      >
        {icon}
      </Link>
    ) : (
      <span aria-hidden="true" className={cn(cell, "border-border bg-card opacity-40")}>
        {icon}
      </span>
    );

  return (
    <nav
      aria-label={t("label")}
      className={cn("flex items-center justify-center gap-2", className)}
    >
      {arrow(page - 1, t("prev"), <ChevronStartIcon className="size-4" />)}
      <ul className="flex items-center gap-2">
        {pageItems(page, count).map((item, i) =>
          item === "gap" ? (
            <li key={`gap-${i}`} aria-hidden="true" className="px-1 text-muted-foreground">
              …
            </li>
          ) : (
            <li key={item}>
              <Link
                href={hrefOf(item)}
                scroll={false}
                aria-label={t("page", { page: item })}
                aria-current={item === page ? "page" : undefined}
                className={cn(
                  cell,
                  item === page
                    ? "border-primary/50 bg-accent-strong/70 text-primary"
                    : "border-border bg-card text-foreground hover:border-border-strong",
                )}
              >
                {item}
              </Link>
            </li>
          ),
        )}
      </ul>
      {arrow(page + 1, t("next"), <ChevronEndIcon className="size-4" />)}
    </nav>
  );
}
