import { useTranslations } from "next-intl";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import {
  customersListHref,
  customerValues,
  type CustomerFilters,
  type CustomerRecord,
} from "@/lib/business/customers";
import { CUSTOMER_FIRST_FIELD, CustomerDialogHeader, CustomerForm } from "./customer-form";

/** "Add customer" (design 01, `?add=1`) or "Edit customer" (design 00, `?edit=<account id>`). */
export function CustomerDialog({
  filters,
  record,
}: {
  filters: CustomerFilters;
  /** The customer being edited; null to add. */
  record: CustomerRecord | null;
}) {
  const t = useTranslations("web.business.customers.dialog");
  const editing = record !== null;
  const closeHref = customersListHref(filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId={CUSTOMER_FIRST_FIELD} dialog="customer-form">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[36rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <CustomerDialogHeader
          titleId="customer-dialog-title"
          title={editing ? t("editTitle") : t("addTitle")}
          subtitle={editing ? t("editBody") : t("addBody")}
          editing={editing}
          closeHref={closeHref}
        />
        <CustomerForm
          id={record?.accountId ?? undefined}
          initial={customerValues(record)}
          back={closeHref}
        />
      </div>
    </PromoOverlay>
  );
}
