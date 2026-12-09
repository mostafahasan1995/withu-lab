"use client";

import { useEffect, useRef } from "react";
import { CloseIcon } from "@/components/icons";
import { Link } from "@/i18n/navigation";

/**
 * "Saved" line at the top of a settings page after an action (`?notice=`). It takes focus so a
 * screen reader reads it, and closes with its link (the page without the notice).
 */
export function SettingsNotice({
  text,
  closeHref,
  closeLabel,
}: {
  text: string;
  closeHref: string;
  closeLabel: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), [text]);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="status"
      data-notice="true"
      className="flex items-center gap-3 rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm font-bold text-success focus-visible:outline-none"
    >
      <span className="flex-1">{text}</span>
      <Link
        href={closeHref}
        scroll={false}
        aria-label={closeLabel}
        className="flex size-7 items-center justify-center rounded-md hover:bg-success/10"
      >
        <CloseIcon className="size-4" />
      </Link>
    </div>
  );
}
