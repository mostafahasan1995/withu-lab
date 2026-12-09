"use client";

import { cn } from "@withu/ui";
import { useLocale } from "next-intl";
import { useFormStatus } from "react-dom";
import { togglePromoAction } from "@/lib/business/promos-actions";
import type { PromoKind } from "@/lib/business/promos";

const track =
  "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-(--duration-fast) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-70";

function Knob({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-5 rounded-full bg-card shadow-sm transition-transform duration-(--duration-fast)",
        on ? "translate-x-5 rtl:-translate-x-5" : "translate-x-0",
      )}
    />
  );
}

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
      data-switch={on ? "on" : "off"}
      className={cn(track, on ? "bg-success" : "bg-muted-foreground/30")}
    >
      <Knob on={on} />
    </button>
  );
}

/**
 * The status (or approval) switch of a row: a one-button form (works without JavaScript) that
 * saves the other state and comes back to the same list. Without an `id` (a unit with no
 * running deal) it is shown off and cannot be used.
 */
export function PromoSwitch({
  kind,
  id,
  active,
  back,
  label,
}: {
  kind: PromoKind;
  id: string | null;
  active: boolean;
  back: string;
  label: string;
}) {
  const locale = useLocale();
  if (!id) {
    return (
      <button
        type="button"
        role="switch"
        aria-checked="false"
        aria-label={label}
        disabled
        data-switch="none"
        className={cn(track, "bg-muted-foreground/20")}
      >
        <Knob on={false} />
      </button>
    );
  }
  return (
    <form action={togglePromoAction} className="inline-flex">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="active" value={active ? "0" : "1"} />
      <Track active={active} label={label} />
    </form>
  );
}
