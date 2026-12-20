import { cn } from "@withu/ui";
import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  CheckIcon,
  ChevronDownIcon,
  ColumnsIcon,
} from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { ChevronEndIcon, PlusIcon, SearchIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { headCell } from "@/components/business/pricing/promo-list";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { CustodyIcon, JournalIcon } from "@/components/business/shell/nav-icons";
import { Link } from "@/i18n/navigation";
import {
  EC_COLUMNS,
  ecHref,
  ecRoutes,
  newJournalEntryHref,
  noEcFilters,
  toggledEcColumns,
  type EcColumn,
  type EcFilters,
  type EcKind,
  type EcNotice,
  type EcPage,
} from "@/lib/business/entries-custody";
import { pageWindow } from "@/lib/business/query";
import { EcExportMenu, type EcExportTable } from "./export-menu";

/**
 * Parts shared by the manual journal entries and custody lists (designs business-journal-entries
 * 00 and business-custody 00): the page title, the toolbar (search, columns, add, ⋮ print /
 * Excel / copy), the card with its table and pages, the empty / error states and the notice.
 * Server components: every choice is a link or a form, so they work without JavaScript (the
 * export menu needs it).
 */

const menuItem =
  "flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const toolButton =
  "h-11 gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium whitespace-nowrap text-foreground hover:bg-accent";

/** One column of a list: its key (for "Columns"), the cell and the same value as text (export). */
export type EcColumnDef<Row> = {
  key: EcColumn;
  cell: (row: Row) => ReactNode;
  text: (row: Row) => string;
  /** Free text (descriptions, names): wraps, so the table keeps inside its card. */
  wrap?: boolean;
};

/** Title and breadcrumb of a list ("القيود اليدوية"). */
export function EcPageHeader({ kind }: { kind: EcKind }) {
  const t = useTranslations("web.business.entriesCustody");
  return (
    <header className="flex flex-col gap-2 print:hidden">
      <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t(`${kind}.title`)}</h1>
      <nav aria-label={t("common.breadcrumb")}>
        <ol className="flex items-center gap-2 text-sm text-muted-foreground">
          <li aria-current="page">{t(`${kind}.title`)}</li>
        </ol>
      </nav>
    </header>
  );
}

/** The add button: the add page (journal entries) or the add dialog over the list (custody). */
const addHrefOf = (kind: EcKind, filters: EcFilters) =>
  kind === "journalEntries"
    ? newJournalEntryHref
    : ecHref(kind, filters, { dialog: { type: "add" } });

/** Search on one side; columns, add and the ⋮ export menu on the other (design 00). */
export function EcToolbar({
  kind,
  filters,
  exportTable,
}: {
  kind: EcKind;
  filters: EcFilters;
  /** The rows of the page, for print / Excel / copy; none when the list failed. */
  exportTable: EcExportTable | null;
}) {
  const t = useTranslations("web.business.entriesCustody");
  const locale = useLocale();
  const show = (column: EcColumn) => !filters.hide.includes(column);

  return (
    <section
      aria-label={t(`${kind}.filtersLabel`)}
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between print:hidden"
    >
      <Form
        action={`/${locale}${ecRoutes[kind]}`}
        role="search"
        className="relative w-full sm:w-80"
      >
        {filters.hide.length ? (
          <input type="hidden" name="hide" value={filters.hide.join(",")} />
        ) : null}
        <label htmlFor={`${kind}-search`} className="sr-only">
          {t(`${kind}.search`)}
        </label>
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <input
          id={`${kind}-search`}
          type="search"
          name="search"
          maxLength={50}
          defaultValue={filters.search ?? ""}
          placeholder={t("common.search")}
          className="h-11 w-full rounded-lg border border-border bg-card ps-10 pe-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </Form>

      <div className="flex flex-wrap items-center gap-3">
        <Dropdown
          testId="columns"
          summaryClassName={toolButton}
          panelClassName="end-0"
          summary={
            <>
              <ColumnsIcon className="size-5 text-muted-foreground" />
              {t("common.columns.label")}
              <ChevronDownIcon className="size-4 text-muted-foreground" />
            </>
          }
        >
          <ul className="flex flex-col">
            {EC_COLUMNS[kind].map((column) => (
              <li key={column}>
                <Link
                  href={ecHref(kind, {
                    ...filters,
                    hide: toggledEcColumns(kind, filters.hide, column),
                  })}
                  data-column={column}
                  data-shown={show(column) ? "true" : "false"}
                  className={menuItem}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-4 items-center justify-center rounded border",
                      show(column)
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border",
                    )}
                  >
                    {show(column) ? <CheckIcon className="size-3" /> : null}
                  </span>
                  {t(`${kind}.columns.${column}` as never)}
                  <span className="sr-only">
                    {show(column) ? t("common.columns.shown") : t("common.columns.hidden")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Dropdown>

        <Link
          href={addHrefOf(kind, filters)}
          scroll={kind === "journalEntries"}
          data-add={kind}
          className={cn(primaryLink, "h-11 px-5")}
        >
          <PlusIcon className="size-4" />
          {t(`${kind}.add`)}
        </Link>

        {exportTable ? <EcExportMenu table={exportTable} /> : null}
      </div>
    </section>
  );
}

const pageButton =
  "inline-flex size-8 items-center justify-center rounded-md border text-sm font-medium";

/** "Showing 4 of 4 entries" and the page links (always shown, like the design). */
function EcFooter({
  kind,
  list,
  filters,
}: {
  kind: EcKind;
  list: EcPage<unknown>;
  filters: EcFilters;
}) {
  const t = useTranslations("web.business.entriesCustody");
  const edge = (page: number, label: string, disabled: boolean, flip: boolean) => {
    const icon = (
      <ChevronEndIcon
        className={cn("size-4", flip ? "rotate-180 rtl:rotate-0" : "rtl:rotate-180")}
      />
    );
    return disabled ? (
      <span
        aria-disabled="true"
        aria-label={label}
        className={cn(pageButton, "border-border text-muted-foreground opacity-50")}
      >
        {icon}
      </span>
    ) : (
      <Link
        href={ecHref(kind, { ...filters, page })}
        aria-label={label}
        className={cn(pageButton, "border-border text-foreground hover:bg-accent")}
      >
        {icon}
      </Link>
    );
  };

  return (
    <div className="flex flex-col items-center gap-3 border-t border-border px-5 py-4 sm:flex-row sm:justify-between lg:px-6 print:hidden">
      <p className="text-xs text-muted-foreground" data-ec-shown>
        {t(`${kind}.shown`, { count: list.rows.length, total: list.total })}
      </p>
      <nav aria-label={t("common.pagination.label")} className="flex items-center gap-1">
        {edge(list.page - 1, t("common.pagination.previous"), list.page <= 1, true)}
        <ol className="flex items-center gap-1">
          {pageWindow(list.page, list.lastPage).map((page, i) =>
            page === null ? (
              <li
                key={`gap-${i}`}
                aria-hidden="true"
                className="px-1 text-sm text-muted-foreground"
              >
                …
              </li>
            ) : (
              <li key={page}>
                <Link
                  href={ecHref(kind, { ...filters, page })}
                  aria-label={t("common.pagination.page", { page })}
                  aria-current={page === list.page ? "page" : undefined}
                  className={cn(
                    pageButton,
                    page === list.page
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border text-foreground hover:bg-accent",
                  )}
                >
                  {page}
                </Link>
              </li>
            ),
          )}
        </ol>
        {edge(list.page + 1, t("common.pagination.next"), list.page >= list.lastPage, false)}
      </nav>
    </div>
  );
}

/**
 * The list card: its title (custody also shows the count, like its design), the table with the
 * shown columns and a last actions cell per row (or an empty note), and the pages.
 */
export function EcTable<Row extends { id: string }>({
  kind,
  list,
  filters,
  columns,
  actions,
}: {
  kind: EcKind;
  list: EcPage<Row>;
  filters: EcFilters;
  columns: EcColumnDef<Row>[];
  /** The actions cell of a row (delete for entries, details for custody). */
  actions: (row: Row) => ReactNode;
}) {
  const t = useTranslations("web.business.entriesCustody");
  const shown = columns.filter((column) => !filters.hide.includes(column.key));
  return (
    <section
      aria-labelledby={`${kind}-card-title`}
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm print:border-0 print:shadow-none"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id={`${kind}-card-title`} className="text-base font-bold text-foreground">
          {t(`${kind}.title`)}
        </h2>
        {kind === "custody" ? (
          <span className="text-xs text-muted-foreground" data-ec-count>
            {t("custody.count", { count: list.total })}
          </span>
        ) : null}
      </header>

      {list.rows.length === 0 ? (
        <EcEmpty kind={kind} filters={filters} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] border-collapse" data-ec-table={kind}>
            <thead className="bg-muted">
              <tr>
                {shown.map((column, i) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={cn(headCell, i === 0 && "ps-5 lg:ps-6")}
                  >
                    {t(`${kind}.columns.${column.key}` as never)}
                  </th>
                ))}
                <th scope="col" className={cn(headCell, "w-20 pe-5 lg:pe-6 print:hidden")}>
                  {t("common.columns.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {list.rows.map((row) => (
                <tr
                  key={row.id}
                  data-row={row.id}
                  className="border-b border-border last:border-b-0"
                >
                  {shown.map((column, i) => (
                    <td
                      key={column.key}
                      data-cell={column.key}
                      className={cn(
                        "whitespace-nowrap px-4 py-4 text-sm text-muted-foreground",
                        i === 0 && "ps-5 lg:ps-6",
                        column.wrap && "min-w-28 max-w-72 whitespace-normal break-words",
                      )}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                  <td className="px-4 py-3 pe-5 lg:pe-6 print:hidden">{actions(row)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <EcFooter kind={kind} list={list} filters={filters} />
    </section>
  );
}

const iconOf = { journalEntries: JournalIcon, custody: CustodyIcon };

/** No row to list: a first-time note (with the add button), or a hint to change the search. */
function EcEmpty({ kind, filters }: { kind: EcKind; filters: EcFilters }) {
  const t = useTranslations("web.business.entriesCustody");
  const filtered = Boolean(filters.search);
  const Icon = iconOf[kind];
  return (
    <div data-state="empty" className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="flex size-12 items-center justify-center rounded-lg bg-accent text-primary">
        <Icon className="size-6" />
      </span>
      <p className="font-bold text-foreground">
        {filtered ? t("common.empty.filteredTitle") : t(`${kind}.empty.title`)}
      </p>
      <p className="max-w-md text-sm text-muted-foreground">
        {filtered ? t("common.empty.filteredBody") : t(`${kind}.empty.body`)}
      </p>
      {filtered ? (
        <Link
          href={ecHref(kind, { ...noEcFilters, hide: filters.hide })}
          className={cn(outlineLink, "mt-2")}
        >
          {t("common.empty.clear")}
        </Link>
      ) : (
        <Link
          href={addHrefOf(kind, filters)}
          scroll={kind === "journalEntries"}
          className={cn(primaryLink, "mt-2")}
        >
          <PlusIcon className="size-4" />
          {t(`${kind}.add`)}
        </Link>
      )}
    </div>
  );
}

/** The backend failed: say so and offer the same URL again. */
export function EcError({ kind, filters }: { kind: EcKind; filters: EcFilters }) {
  const t = useTranslations("web.business.entriesCustody");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t(`${kind}.error`)}</p>
      <p className="text-sm text-muted-foreground">{t("common.error.body")}</p>
      <Link href={ecHref(kind, filters)} className={cn(primaryLink, "mt-2")}>
        {t("common.error.retry")}
      </Link>
    </section>
  );
}

/** Note after a write (`?notice=`). */
export function EcNoticeBanner({ kind, notice }: { kind: EcKind; notice: EcNotice }) {
  const t = useTranslations("web.business.entriesCustody");
  const failed = notice.endsWith("_failed");
  return (
    <p
      role={failed ? "alert" : "status"}
      data-notice={notice}
      className={cn(
        "rounded-xl px-4 py-3 text-sm font-medium print:hidden",
        failed ? tones.danger : tones.success,
      )}
    >
      {t(`${kind}.notice.${notice}`)}
    </p>
  );
}

/**
 * Title of a sub-page with the back button after it and the breadcrumb under it
 * ("القيود اليدوية • اضافة قيد"), like journal entries design 01 and custody design 03.
 */
export function EcSubPageHeader({ kind, title }: { kind: EcKind; title: string }) {
  const t = useTranslations("web.business.entriesCustody");
  const listHref = ecRoutes[kind];
  return (
    <header className="flex flex-col gap-2 print:hidden">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{title}</h1>
        <Link
          href={listHref}
          aria-label={t("common.back")}
          data-back
          className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronEndIcon className="size-4 rtl:rotate-180" />
        </Link>
      </div>
      <nav aria-label={t("common.breadcrumb")}>
        <ol className="flex items-center gap-2 text-sm text-muted-foreground">
          <li>
            <Link href={listHref} className="hover:text-foreground">
              {t(`${kind}.title`)}
            </Link>
          </li>
          <li aria-hidden="true" className="size-1 rounded-full bg-muted-foreground" />
          <li aria-current="page">{title}</li>
        </ol>
      </nav>
    </header>
  );
}
