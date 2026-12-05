import type { Locale } from "@withu/i18n";
import { parseEcDialog, parseEcFilters, parseEcNotice } from "@/lib/business/entries-custody";
import { getJournalEntries } from "@/lib/business/entries-custody-data";
import type { SearchParams } from "@/lib/business/query";
import { JournalListView } from "./journal-list";

/** Loads the manual entries list of the URL (`?search=&hide=&page=&delete=&notice=`). */
export async function JournalListPage({ locale, query }: { locale: Locale; query: SearchParams }) {
  const filters = parseEcFilters("journalEntries", query);
  const dialog = parseEcDialog("journalEntries", query);
  const result = await getJournalEntries(locale, filters);
  return (
    <JournalListView
      result={result}
      filters={filters}
      notice={parseEcNotice(query)}
      deleteId={dialog?.type === "delete" ? dialog.id : null}
    />
  );
}
