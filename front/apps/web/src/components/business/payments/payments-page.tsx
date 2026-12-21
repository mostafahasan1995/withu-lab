import type { Locale } from "@withu/i18n";
import { getPaymentsList } from "@/lib/business/payments-data";
import { parsePaymentFilters } from "@/lib/business/payments";
import type { SearchParams } from "@/lib/business/query";
import { PaymentsError, PaymentsHeader, PaymentsList, PaymentsSearch } from "./payments-list";

/**
 * The customer payments page (design A16): title, the search box, and the list card with its
 * pages. Every choice is a URL search param (src/lib/business/payments.ts). Guarded by the
 * business layout.
 */
export async function PaymentsPage({ locale, query }: { locale: Locale; query: SearchParams }) {
  const filters = parsePaymentFilters(query);
  const result = await getPaymentsList(locale, filters);
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-page="payments">
      <PaymentsHeader />
      <PaymentsSearch filters={filters} />
      {result.state === "error" ? (
        <PaymentsError filters={filters} />
      ) : (
        <PaymentsList list={result} filters={filters} />
      )}
    </div>
  );
}
