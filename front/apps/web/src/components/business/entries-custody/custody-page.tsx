import type { Locale } from "@withu/i18n";
import { parseEcDialog, parseEcFilters, parseEcNotice } from "@/lib/business/entries-custody";
import { getCustodyList } from "@/lib/business/entries-custody-data";
import { getEmployeeOptions } from "@/lib/business/hr-adjustments-data";
import type { SearchParams } from "@/lib/business/query";
import { CustodyDialog, CustodyList } from "./custody-list";
import { EcError, EcNoticeBanner, EcPageHeader, EcToolbar } from "./list-parts";

/**
 * The custody page (design business-custody): title, notice, toolbar, the list card and the add
 * dialog of the URL. Every choice is a URL search param (src/lib/business/entries-custody.ts).
 */
export async function CustodyPage({ locale, query }: { locale: Locale; query: SearchParams }) {
  const filters = parseEcFilters("custody", query);
  const notice = parseEcNotice(query);
  const dialog = parseEcDialog("custody", query);
  const [result, employees] = await Promise.all([
    getCustodyList(locale, filters),
    dialog?.type === "add" ? getEmployeeOptions(locale) : Promise.resolve([]),
  ]);
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-ec-page="custody">
      <EcPageHeader kind="custody" />
      {notice ? <EcNoticeBanner kind="custody" notice={notice} /> : null}
      {result.state === "error" ? (
        <>
          <EcToolbar kind="custody" filters={filters} exportTable={null} />
          <EcError kind="custody" filters={filters} />
        </>
      ) : (
        <CustodyList list={result} filters={filters} />
      )}
      {dialog?.type === "add" ? <CustodyDialog filters={filters} employees={employees} /> : null}
    </div>
  );
}
