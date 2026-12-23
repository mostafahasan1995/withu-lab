"use client";

import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { CloseIcon } from "@/components/icons";
import { Link, useRouter } from "@/i18n/navigation";

type Props = {
  /** Where closing goes: the page without the dialog's search param. */
  closeHref: string;
  labelledBy: string;
  describedBy?: string;
  /** `form`: add / edit dialogs (43rem); `confirm`: the small delete question. */
  size: "form" | "confirm";
  /** `data-dialog` of the panel, for tests. */
  name: string;
  /** Field that gets the focus when the dialog opens (else the panel). */
  focusId?: string;
  children: React.ReactNode;
};

/**
 * Modal of the settings pages, opened by a URL search param (`?add=1`, `?edit=<id>`, …) so it
 * renders on the server and survives a reload. The page behind is blurred like the design;
 * Escape or the backdrop closes it.
 */
export function DialogFrame({
  closeHref,
  labelledBy,
  describedBy,
  size,
  name,
  focusId,
  children,
}: Props) {
  const t = useTranslations("admin.settings.dialog");
  const router = useRouter();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = (focusId && document.getElementById(focusId)) || panel.current;
    target?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") router.replace(closeHref, { scroll: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeHref, focusId, router]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <Link
        href={closeHref}
        scroll={false}
        aria-label={t("close")}
        tabIndex={-1}
        className="absolute inset-0 bg-scrim/40 backdrop-blur-sm"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        data-dialog={name}
        className={cn(
          "relative flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl focus-visible:outline-none",
          size === "form" ? "max-w-[41.25rem]" : "max-w-[19.125rem]",
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** Header of an add / edit dialog: icon box, title and line, and the close button. */
export function DialogHeader({
  titleId,
  title,
  subtitle,
  icon,
  closeHref,
}: {
  titleId: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  closeHref: string;
}) {
  const t = useTranslations("admin.settings.dialog");
  return (
    <div className="flex items-center gap-3 border-b border-border px-5 py-4 sm:px-6">
      <span className="flex size-[2.625rem] shrink-0 items-center justify-center rounded-lg border border-border bg-accent text-primary">
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 id={titleId} className="truncate text-lg font-bold text-foreground">
          {title}
        </h2>
        <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
      </div>
      <Link
        href={closeHref}
        scroll={false}
        aria-label={t("close")}
        data-action="close"
        className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border text-foreground hover:bg-accent"
      >
        <CloseIcon className="size-4" />
      </Link>
    </div>
  );
}
