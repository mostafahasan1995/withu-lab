import { useTranslations } from "next-intl";
import { PromoDialogHeader } from "@/components/business/pricing/promo-form";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import {
  invoicesHref,
  type InvoiceFilters,
  type ParentOption,
  type PurchaseLookups,
} from "@/lib/business/purchases";
import { FailureBox } from "./form-fields";
import { InvoiceForm } from "./invoice-form";

/** "إضافة فاتورة" over the returned list (design business-purchases 02), `?add=1`. */
export function ReturnedDialog({
  filters,
  lookups,
  parents,
}: {
  filters: InvoiceFilters;
  lookups: PurchaseLookups | null;
  parents: ParentOption[];
}) {
  const t = useTranslations("web.business.purchases.form");
  const closeHref = invoicesHref("returned", filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId="inv-invoiceNumber" dialog="returned-form">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="returned-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[43.75rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <PromoDialogHeader
          titleId="returned-dialog-title"
          title={t("returnedTitle")}
          subtitle={t("returnedBody")}
          editing={false}
          closeHref={closeHref}
        />
        {lookups ? (
          <InvoiceForm
            kind="returned"
            lookups={lookups}
            parents={parents}
            back={closeHref}
            cancelHref={closeHref}
          />
        ) : (
          <div className="p-6">
            <FailureBox title={t("failure.lookups")} />
          </div>
        )}
      </div>
    </PromoOverlay>
  );
}
