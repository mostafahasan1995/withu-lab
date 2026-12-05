"use client";

import { cn } from "@withu/ui";
import { useLocale } from "next-intl";
import { useFormStatus } from "react-dom";
import { toggleContractAction } from "@/lib/business/contracts-actions";

function Track({ active, label }: { active: boolean; label: string }) {
  const { pending } = useFormStatus();
  // While the change is saved, the switch already shows the new state.
  const on = pending ? !active : active;
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-busy={pending || undefined}
      disabled={pending}
      data-contract-switch={on ? "on" : "off"}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-(--duration-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-70",
        on ? "bg-success" : "bg-muted-foreground/30",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-5 rounded-full bg-card shadow-sm transition-transform duration-(--duration-fast)",
          on ? "translate-x-5 rtl:-translate-x-5" : "translate-x-0",
        )}
      />
    </button>
  );
}

/**
 * The status switch of a contract row: a one-button form (works without JavaScript) that saves
 * the other state and comes back to the same list.
 */
export function StatusSwitch({
  id,
  active,
  back,
  label,
}: {
  id: string;
  active: boolean;
  /** The list href to come back to. */
  back: string;
  label: string;
}) {
  const locale = useLocale();
  return (
    <form action={toggleContractAction} className="inline-flex">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="contractId" value={id} />
      <input type="hidden" name="active" value={active ? "0" : "1"} />
      <input type="hidden" name="back" value={back} />
      <Track active={active} label={label} />
    </form>
  );
}
