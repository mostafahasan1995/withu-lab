import { useTranslations } from "next-intl";
import { CustomerDialogHeader } from "@/components/business/customers/customer-form";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import {
  warehousesListHref,
  warehouseValues,
  type CityOption,
  type WarehouseFilters,
  type WarehouseRecord,
} from "@/lib/business/warehouses";
import { WAREHOUSE_FIRST_FIELD, WarehouseForm } from "./warehouse-form";

/** "Add warehouse" (design 01, `?add=1`) or "Edit warehouse" (design 02, `?edit=<id>`). */
export function WarehouseDialog({
  filters,
  record,
  cities,
}: {
  filters: WarehouseFilters;
  /** The warehouse being edited; null to add. */
  record: WarehouseRecord | null;
  cities: CityOption[];
}) {
  const t = useTranslations("web.business.warehouses.dialog");
  const editing = record !== null;
  const closeHref = warehousesListHref(filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId={WAREHOUSE_FIRST_FIELD} dialog="warehouse-form">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="warehouse-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[43rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <CustomerDialogHeader
          titleId="warehouse-dialog-title"
          title={editing ? t("editTitle") : t("addTitle")}
          subtitle={editing ? t("editBody") : t("addBody")}
          editing={editing}
          closeHref={closeHref}
        />
        <WarehouseForm
          id={record?.id}
          initial={warehouseValues(record)}
          cities={cities}
          back={closeHref}
        />
      </div>
    </PromoOverlay>
  );
}
