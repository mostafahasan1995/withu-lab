import { useTranslations } from "next-intl";
import { PromoDialogHeader } from "@/components/business/pricing/promo-form";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { FailureBox } from "@/components/business/purchases/form-fields";
import {
  supplierValuesOf,
  suppliersHref,
  type SupplierFilters,
  type SupplierRow,
} from "@/lib/business/suppliers";
import { SupplierForm } from "./supplier-form";

/** "إضافة مورد" (design 01, `?add=1`) or "تعديل مورد" (02, `?edit=<id>`) over the list. */
export function SupplierDialog({
  filters,
  editing,
  row,
}: {
  filters: SupplierFilters;
  editing: boolean;
  /** Edit: the supplier (null when it is not the owner's or is gone). */
  row: SupplierRow | null;
}) {
  const t = useTranslations("web.business.suppliers.form");
  const closeHref = suppliersHref(filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId="supplier-name" dialog="supplier-form">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="supplier-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[43.75rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <PromoDialogHeader
          titleId="supplier-dialog-title"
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
          <SupplierForm id={row?.id} initial={supplierValuesOf(row)} back={closeHref} />
        )}
      </div>
    </PromoOverlay>
  );
}
