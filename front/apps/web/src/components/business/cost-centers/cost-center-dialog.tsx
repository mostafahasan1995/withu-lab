import { useTranslations } from "next-intl";
import { PromoDialogHeader } from "@/components/business/pricing/promo-form";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { FailureBox } from "@/components/business/purchases/form-fields";
import {
  costCenterValuesOf,
  costCentersHref,
  type CostCenterFilters,
  type CostCenterRow,
} from "@/lib/business/cost-centers";
import { CostCenterForm } from "./cost-center-form";

/** "إضافة مركز تكلفة" (design A26 02, `?add=1`) or "تعديل مركز تكلفة" (03, `?edit=<id>`). */
export function CostCenterDialog({
  filters,
  editing,
  row,
}: {
  filters: CostCenterFilters;
  editing: boolean;
  /** Edit: the center (null when it is not the owner's or is gone). */
  row: CostCenterRow | null;
}) {
  const t = useTranslations("web.business.costCenters.form");
  const closeHref = costCentersHref(filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId="cost-center-name" dialog="cost-center-form">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cost-center-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[43.75rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <PromoDialogHeader
          titleId="cost-center-dialog-title"
          title={editing ? t("editTitle") : t("addTitle")}
          subtitle={editing ? t("editBody") : t("addBody")}
          editing={editing}
          closeHref={closeHref}
        />
        {editing && !row ? (
          <div className="p-6">
            <FailureBox title={t("failure.not_found")} />
          </div>
        ) : (
          <CostCenterForm id={row?.id} initial={costCenterValuesOf(row)} back={closeHref} />
        )}
      </div>
    </PromoOverlay>
  );
}
