import { useTranslations } from "next-intl";
import { PromoDialogHeader } from "@/components/business/pricing/promo-form";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { advanceValues, bonusValues, deductionValues } from "@/lib/business/hr-adjustment-forms";
import type {
  AdvanceRow,
  BonusRow,
  DeductionRow,
  EmployeeOption,
} from "@/lib/business/hr-adjustment-rows";
import {
  hrAdjustHref,
  type HrAdjustFilters,
  type HrAdjustKind,
} from "@/lib/business/hr-adjustments";
import { HrAdjustForm } from "./hr-form";

type RowOf = { bonuses: BonusRow; deductions: DeductionRow; advances: AdvanceRow };

/**
 * The add / edit dialog over a list (`?add=1`, `?edit=<id>`; screens 00 and 01 of each
 * design): icon tile, title and subtitle, ✕, the form.
 */
export function HrAdjustDialog<Kind extends HrAdjustKind>({
  kind,
  filters,
  row,
  employees,
}: {
  kind: Kind;
  filters: HrAdjustFilters;
  /** The row to edit; null to add. */
  row: RowOf[Kind] | null;
  employees: EmployeeOption[];
}) {
  const t = useTranslations("web.business.hrAdjustments");
  const key: HrAdjustKind = kind;
  const editing = row !== null;
  const closeHref = hrAdjustHref(kind, filters);
  const titleId = `${kind}-dialog-title`;
  const initial =
    kind === "bonuses"
      ? bonusValues(row as BonusRow | null)
      : kind === "deductions"
        ? deductionValues(row as DeductionRow | null)
        : advanceValues(row as AdvanceRow | null);
  // The bonus edit dialog starts at the type (it has no employee field).
  const focusId = kind === "bonuses" && editing ? "hr-type" : "hr-employeeId";
  return (
    <PromoOverlay closeHref={closeHref} focusId={focusId} dialog={`${kind}-form`}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[43rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <PromoDialogHeader
          titleId={titleId}
          title={editing ? t(`${key}.editTitle`) : t(`${key}.addTitle`)}
          subtitle={editing ? t(`${key}.editBody`) : t(`${key}.addBody`)}
          editing={editing}
          closeHref={closeHref}
        />
        <HrAdjustForm
          kind={kind}
          id={row?.id}
          initial={initial}
          back={closeHref}
          employees={employees}
        />
      </div>
    </PromoOverlay>
  );
}
