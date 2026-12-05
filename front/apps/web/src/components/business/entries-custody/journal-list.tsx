import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { TrashIcon } from "@/components/business/contracts/contract-icons";
import { CloseIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { Link } from "@/i18n/navigation";
import {
  ecHref,
  type EcFilters,
  type EcNotice,
  type EcPage,
  type EcResult,
} from "@/lib/business/entries-custody";
import type { JournalRow } from "@/lib/business/entries-custody-rows";
import { deleteJournalAction } from "@/lib/business/journal-actions";
import type { EcExportTable } from "./export-menu";
import {
  EcError,
  EcNoticeBanner,
  EcPageHeader,
  EcTable,
  EcToolbar,
  type EcColumnDef,
} from "./list-parts";

const fixedFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const dash = (value: string | null) => value ?? "-";

/** The columns of the list, in the design's order (design 00). */
function useJournalColumns(): EcColumnDef<JournalRow>[] {
  const t = useTranslations("web.business.entriesCustody.common");
  const money = (value: number | null) =>
    value === null ? "-" : `${fixedFormat.format(value)} ${t("currency")}`;
  return [
    {
      key: "number",
      cell: (r) => (
        <span dir="ltr" className="font-bold text-primary">
          {r.number ? `#${r.number}` : "-"}
        </span>
      ),
      text: (r) => (r.number ? `#${r.number}` : "-"),
    },
    {
      key: "description",
      cell: (r) => <span className="font-bold text-foreground">{dash(r.description)}</span>,
      text: (r) => dash(r.description),
      wrap: true,
    },
    {
      key: "date",
      cell: (r) => <span dir="ltr">{dash(r.date)}</span>,
      text: (r) => dash(r.date),
    },
    { key: "lines", cell: (r) => r.lines, text: (r) => String(r.lines) },
    {
      key: "amount",
      cell: (r) => (
        <span dir="ltr" className="font-bold text-foreground">
          {money(r.amount)}
        </span>
      ),
      text: (r) => money(r.amount),
    },
  ];
}

/** Toolbar and list card of the manual entries; each row has the delete (trash) button. */
function JournalTable({ list, filters }: { list: EcPage<JournalRow>; filters: EcFilters }) {
  const t = useTranslations("web.business.entriesCustody");
  const columns = useJournalColumns();
  const shown = columns.filter((column) => !filters.hide.includes(column.key));
  const exportTable: EcExportTable = {
    headers: shown.map((column) => t(`journalEntries.columns.${column.key}` as never)),
    rows: list.rows.map((r) => shown.map((column) => column.text(r))),
    fileName: `${t("journalEntries.title")}-${list.page}`,
  };
  return (
    <>
      <EcToolbar kind="journalEntries" filters={filters} exportTable={exportTable} />
      <EcTable
        kind="journalEntries"
        list={list}
        filters={filters}
        columns={columns}
        actions={(r) => (
          <Link
            href={ecHref("journalEntries", filters, { dialog: { type: "delete", id: r.id } })}
            scroll={false}
            data-delete={r.id}
            aria-label={t("journalEntries.deleteLabel", {
              name: r.number ? `#${r.number}` : (r.description ?? ""),
            })}
            className="inline-flex size-9 items-center justify-center rounded-md text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <TrashIcon className="size-5" />
          </Link>
        )}
      />
    </>
  );
}

const DELETE_CANCEL_ID = "journal-delete-cancel";

/** "Delete this entry?" over the list (`?delete=<id>`); the confirm button posts the delete. */
function JournalDeleteDialog({ id, filters }: { id: string; filters: EcFilters }) {
  const t = useTranslations("web.business.entriesCustody");
  const locale = useLocale();
  const closeHref = ecHref("journalEntries", filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId={DELETE_CANCEL_ID} dialog="delete">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="journal-delete-title"
        aria-describedby="journal-delete-body"
        className="relative flex w-full max-w-sm flex-col items-center gap-3 rounded-xl bg-card p-6 text-center text-card-foreground shadow-xl"
      >
        <Link
          href={closeHref}
          scroll={false}
          aria-label={t("common.dialog.close")}
          className="absolute end-4 top-4 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CloseIcon className="size-4" />
        </Link>
        <span
          className={cn(
            "flex size-12 items-center justify-center rounded-lg border border-destructive/20",
            tones.danger,
          )}
        >
          <TrashIcon className="size-6" />
        </span>
        <h2 id="journal-delete-title" className="text-lg font-bold text-foreground">
          {t("journalEntries.delete.title")}
        </h2>
        <p id="journal-delete-body" className="text-sm text-muted-foreground">
          {t("journalEntries.delete.body")}
        </p>
        <form action={deleteJournalAction} className="mt-2 flex w-full flex-col gap-2 sm:flex-row">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="back" value={closeHref} />
          <button
            type="submit"
            data-confirm-delete="true"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-destructive px-4 text-sm font-bold text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("common.dialog.confirm")}
          </button>
          <Link
            id={DELETE_CANCEL_ID}
            href={closeHref}
            scroll={false}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("common.dialog.cancel")}
          </Link>
        </form>
      </div>
    </PromoOverlay>
  );
}

/**
 * The manual journal entries page body (design business-journal-entries 00): title, notice,
 * toolbar, the list card and the delete dialog of the URL.
 */
export function JournalListView({
  result,
  filters,
  notice,
  deleteId,
}: {
  result: EcResult<JournalRow>;
  filters: EcFilters;
  notice: EcNotice | null;
  deleteId: string | null;
}) {
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-ec-page="journalEntries">
      <EcPageHeader kind="journalEntries" />
      {notice ? <EcNoticeBanner kind="journalEntries" notice={notice} /> : null}
      {result.state === "error" ? (
        <>
          <EcToolbar kind="journalEntries" filters={filters} exportTable={null} />
          <EcError kind="journalEntries" filters={filters} />
        </>
      ) : (
        <JournalTable list={result} filters={filters} />
      )}
      {deleteId ? <JournalDeleteDialog id={deleteId} filters={filters} /> : null}
    </div>
  );
}
