"use client";

import { cn } from "@withu/ui";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * A small menu on a <details> element: it opens and works without JavaScript; with it, a click
 * outside, Escape or choosing an item closes it. The items are links or forms (server-rendered).
 */
export function Dropdown({
  summary,
  summaryLabel,
  summaryClassName,
  panelClassName,
  children,
  testId,
}: {
  summary: ReactNode;
  /** Accessible name when the summary is only an icon. */
  summaryLabel?: string;
  summaryClassName?: string;
  panelClassName?: string;
  children: ReactNode;
  testId?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const details = ref.current;
    if (!details) return;
    const close = () => {
      details.open = false;
    };
    const onPointer = (event: PointerEvent) => {
      if (details.open && !details.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && details.open) {
        close();
        details.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <details ref={ref} className="group relative" data-dropdown={testId}>
      <summary
        aria-label={summaryLabel}
        className={cn(
          "flex cursor-pointer list-none items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden",
          summaryClassName,
        )}
      >
        {summary}
      </summary>
      <div
        className={cn(
          "absolute top-full z-30 mt-2 min-w-44 rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-lg",
          panelClassName,
        )}
        onClick={(event) => {
          // A chosen item (link or submit button) closes the menu; the page may stay mounted.
          if ((event.target as HTMLElement).closest("a, button")) {
            if (ref.current) ref.current.open = false;
          }
        }}
      >
        {children}
      </div>
    </details>
  );
}
