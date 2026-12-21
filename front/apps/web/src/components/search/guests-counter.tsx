"use client";

import { useTranslations } from "next-intl";
import { MinusIcon, PlusIcon } from "@/components/site/icons";
import {
  canChange,
  changeGuests,
  guestKinds,
  type GuestKind,
  type Guests,
} from "@/lib/search/guests";

const stepButton =
  "flex size-[1.875rem] items-center justify-center rounded-lg border border-input bg-card text-primary transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-50";

/** Adults / children / infants / pets counters of the guests popup. */
export function GuestsCounter({
  value,
  onChange,
}: {
  value: Guests;
  onChange: (guests: Guests) => void;
}) {
  const t = useTranslations("web.search");
  const hint: Record<GuestKind, string> = {
    adults: t("adultsHint"),
    children: t("childrenHint"),
    infants: t("infantsHint"),
    pets: t("petsHint"),
  };

  return (
    <ul className="divide-y divide-border">
      {guestKinds.map((kind) => {
        const label = t(kind);
        return (
          <li key={kind} className="flex items-center justify-between gap-4 py-4">
            <div>
              <p id={`guests-${kind}`} className="text-base font-bold">
                {label}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{hint[kind]}</p>
            </div>
            <div
              role="group"
              aria-labelledby={`guests-${kind}`}
              className="flex items-center gap-2.5"
            >
              <button
                type="button"
                className={stepButton}
                aria-label={t("decrease", { label })}
                disabled={!canChange(value, kind, -1)}
                onClick={() => onChange(changeGuests(value, kind, -1))}
              >
                <MinusIcon className="size-4" strokeWidth={1.75} />
              </button>
              <output aria-live="polite" className="w-5 text-center text-base font-bold">
                {value[kind]}
              </output>
              <button
                type="button"
                className={stepButton}
                aria-label={t("increase", { label })}
                disabled={!canChange(value, kind, 1)}
                onClick={() => onChange(changeGuests(value, kind, 1))}
              >
                <PlusIcon className="size-4" strokeWidth={1.75} />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
