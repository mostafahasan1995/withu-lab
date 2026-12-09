"use client";

import { bulkFormId } from "./bulk";

/**
 * The header checkbox of a list: ticks or clears every row checkbox of the page (needs
 * JavaScript; without it each row is ticked on its own).
 */
export function SelectAll({ kind, label }: { kind: string; label: string }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      data-select-all="true"
      onChange={(event) => {
        const checked = event.currentTarget.checked;
        document
          .querySelectorAll<HTMLInputElement>(`input[data-bulk][form="${bulkFormId(kind)}"]`)
          .forEach((box) => {
            box.checked = checked;
          });
      }}
      className="size-4 cursor-pointer rounded border-border accent-primary"
    />
  );
}
