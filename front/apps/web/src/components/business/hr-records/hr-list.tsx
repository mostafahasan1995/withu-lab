import { cn } from "@withu/ui";
import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  CheckIcon,
  ChevronDownIcon,
  ColumnsIcon,
  TrashIcon,
} from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { ChevronEndIcon, CloseIcon, PlusIcon, SearchIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import {
  HR_COLUMNS,
  hrHref,
  hrRoutes,
  noHrFilters,
  payrollYears,
  toggledHrColumns,
  type HrColumn,
  type HrFilters,
  type HrKind,
  type HrNotice,
  type HrPage,
} from "@/lib/business/hr-records";
import { deleteHrAction } from "@/lib/business/hr-records-actions";
import { pageWindow } from "@/lib/business/query";
import { ExportMenu } from "./export-menu";
import { PeopleIcon } from "./hr-icons";

/**
 * Parts shared by the HR record lists (designs hr-attendance, hr-salaries, hr-entitlements,
 * hr-insurance): the page header, the toolbar, the card with its pages, the empty / error
 * states, the notice and the delete dialog. Server components: every choice is a link or a
 * form, so they work without JavaScript (the ⋮ export menu needs it).
 */

const NS = "web.business.hrPayroll";

const menuItem =
  "flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const toolButton =
  "h-11 gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium whitespace-nowrap text-foreground hover:bg-accent";

export const headCell =
  "whitespace-nowrap px-4 py-3.5 text-start text-xs font-medium text-muted-foreground";
export const bodyCell = "whitespace-nowrap px-4 py-4 text-sm text-muted-foreground";

/** Title and breadcrumb ("الحضور" / "الحضور", like the design). */
export function HrPageHeader({ kind }: { kind: HrKind }) {
  const t = useTranslations(NS);
  return (
    <header className="flex flex-col gap-2">
      <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t(`${kind}.title`)}</h1>
      <nav aria-label={t("common.breadcrumb")}>
        <ol className="flex items-center gap-2 text-sm text-muted-foreground">
          <li aria-current="page">{t(`${kind}.title`)}</li>
        </ol>
      </nav>
    </header>
  );
}

/** The ⋮ export menu's data: the shown columns' titles and the rows' cell texts. */
export type ExportData = { head: string[]; body: string[][]; fileName: string };

/**
 * Search (and, for salaries, the year and month), then columns, the add button and the ⋮
 * export menu. Each list passes what its design has.
 */
export function HrToolbar({
  kind,
  filters,
  addLabel,
  exportData,
}: {
  kind: HrKind;
  filters: HrFilters;
  /** "اضافة"; none for salaries. */
  addLabel?: string;
  /** The ⋮ menu (print, Excel, copy); none on the attendance page (design). */
  exportData?: ExportData;
}) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const action = `/${locale}${hrRoutes[kind]}`;
  const show = (column: HrColumn) => !filters.hide.includes(column);
  const keep = (
    <>
      {filters.year !== null ? <input type="hidden" name="year" value={filters.year} /> : null}
      {filters.month !== null ? <input type="hidden" name="month" value={filters.month} /> : null}
      {filters.hide.length ? (
        <input type="hidden" name="hide" value={filters.hide.join(",")} />
      ) : null}
    </>
  );
  const months = Array.from({ length: 12 }, (_, i) => i + 1);

  return (
    <section
      aria-label={t("common.filtersLabel")}
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between print:hidden"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Form action={action} role="search" className="relative w-full sm:w-64">
          {keep}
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

        {kind === "salaries" ? (
          <div className="flex items-center gap-3">
            <Dropdown
              testId="year"
              summaryLabel={t("salaries.year")}
              summaryClassName={cn(toolButton, "min-w-24 justify-between")}
              panelClassName="start-0 max-h-72 overflow-y-auto"
              summary={
                <>
                  <span>
                    <span className="sr-only">{t("salaries.year")}: </span>
                    <span dir="ltr">{filters.year}</span>
                  </span>
                  <ChevronDownIcon className="size-4 text-muted-foreground" />
                </>
              }
            >
              <ul className="flex flex-col">
                {payrollYears().map((year) => (
                  <li key={year}>
                    <Link
                      href={hrHref(kind, { ...filters, year, page: 1 })}
                      aria-current={filters.year === year ? "true" : undefined}
                      data-year={year}
                      className={menuItem}
                    >
                      <span className="flex-1" dir="ltr">
                        {year}
                      </span>
                      {filters.year === year ? <CheckIcon className="size-4 text-primary" /> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </Dropdown>
            <Dropdown
              testId="month"
              summaryLabel={t("salaries.month")}
              summaryClassName={cn(toolButton, "min-w-24 justify-between")}
              panelClassName="start-0 max-h-72 overflow-y-auto"
              summary={
                <>
                  <span>
                    <span className="sr-only">{t("salaries.month")}: </span>
                    {filters.month ? t(`salaries.months.${filters.month}`) : ""}
                  </span>
                  <ChevronDownIcon className="size-4 text-muted-foreground" />
                </>
              }
            >
              <ul className="flex flex-col">
                {months.map((month) => (
                  <li key={month}>
                    <Link
                      href={hrHref(kind, { ...filters, month, page: 1 })}
                      aria-current={filters.month === month ? "true" : undefined}
                      data-month={month}
                      className={menuItem}
                    >
                      <span className="flex-1">{t(`salaries.months.${month}`)}</span>
                      {filters.month === month ? (
                        <CheckIcon className="size-4 text-primary" />
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </Dropdown>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Dropdown
          testId="columns"
          summaryClassName={toolButton}
          panelClassName="end-0 max-h-96 overflow-y-auto"
          summary={
            <>
              <ColumnsIcon className="size-5 text-muted-foreground" />
              {t("common.columns.label")}
              <ChevronDownIcon className="size-4 text-muted-foreground" />
            </>
          }
        >
          <ul className="flex flex-col">
            {(HR_COLUMNS[kind] as readonly HrColumn[]).map((column) => (
              <li key={column}>
                <Link
                  href={hrHref(kind, {
                    ...filters,
                    hide: toggledHrColumns(kind, filters.hide, column),
                  })}
                  data-column={column}
                  data-shown={show(column) ? "true" : "false"}
                  className={menuItem}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded border",
                      show(column)
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border",
                    )}
                  >
                    {show(column) ? <CheckIcon className="size-3" /> : null}
                  </span>
                  <span className="whitespace-nowrap">{t(`${kind}.columns.${column}`)}</span>
                  <span className="sr-only">
                    {show(column) ? t("common.columns.shown") : t("common.columns.hidden")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Dropdown>

        {addLabel ? (
          <Link
            href={hrHref(kind, filters, { dialog: { type: "add" } })}
            scroll={false}
            data-add={kind}
            className={cn(primaryLink, "h-11 px-5")}
          >
            <PlusIcon className="size-4" />
            {addLabel}
          </Link>
        ) : null}

        {exportData ? (
          <ExportMenu
            head={exportData.head}
            body={exportData.body}
            fileName={exportData.fileName}
            labels={{
              menu: t("common.export.menu"),
              print: t("common.export.print"),
              excel: t("common.export.excel"),
              copy: t("common.export.copy"),
              copied: t("common.export.copied"),
            }}
          />
        ) : null}
      </div>
    </section>
  );
}

const pageButton =
  "inline-flex size-8 items-center justify-center rounded-md border text-sm font-medium";

/** "Showing 4 of 4" and the page links (always shown, like the design). */
function HrFooter({
  kind,
  list,
  filters,
}: {
  kind: HrKind;
  list: HrPage<unknown>;
  filters: HrFilters;
}) {
  const t = useTranslations(NS);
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
        href={hrHref(kind, { ...filters, page })}
        aria-label={label}
        className={cn(pageButton, "border-border text-foreground hover:bg-accent")}
      >
        {icon}
      </Link>
    );
  };

  return (
    <div className="flex flex-col items-center gap-3 border-t border-border px-5 py-4 sm:flex-row sm:justify-between lg:px-6 print:hidden">
      <p className="text-xs text-muted-foreground" data-hr-shown>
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
                  href={hrHref(kind, { ...filters, page })}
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

/** The list card: title (and, for attendance, the count), the table or an empty note, pages. */
export function HrCard({
  kind,
  list,
  filters,
  addLabel,
  children,
}: {
  kind: HrKind;
  list: HrPage<unknown>;
  filters: HrFilters;
  addLabel?: string;
  /** The table (only drawn when there are rows). */
  children: ReactNode;
}) {
  const t = useTranslations(NS);
  return (
    <section
      aria-labelledby={`${kind}-card-title`}
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm print:border-0 print:shadow-none"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id={`${kind}-card-title`} className="text-base font-bold text-foreground">
          {t(`${kind}.title`)}
        </h2>
        {kind === "attendance" ? (
          <span className="text-xs text-muted-foreground" data-hr-total>
            {t(`${kind}.count`, { count: list.total })}
          </span>
        ) : null}
      </header>

      {list.rows.length === 0 ? (
        <HrEmpty kind={kind} filters={filters} addLabel={addLabel} />
      ) : (
        // Scrolls sideways when the columns do not fit (the salaries always on smaller screens).
        <div
          className={cn(
            "overflow-x-auto",
            kind !== "salaries" && "xl:overflow-visible",
            "print:overflow-visible",
          )}
        >
          {children}
        </div>
      )}

      <HrFooter kind={kind} list={list} filters={filters} />
    </section>
  );
}

/** No row to list: a first-time note (with the add button), or a hint to change the search. */
export function HrEmpty({
  kind,
  filters,
  addLabel,
}: {
  kind: HrKind;
  filters: HrFilters;
  addLabel?: string;
}) {
  const t = useTranslations(NS);
  const filtered = Boolean(filters.search);
  return (
    <div data-state="empty" className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="flex size-12 items-center justify-center rounded-lg bg-accent text-primary">
        <PeopleIcon className="size-6" />
      </span>
      <p className="font-bold text-foreground">
        {filtered ? t("common.empty.filteredTitle") : t(`${kind}.empty.title`)}
      </p>
      <p className="max-w-md text-sm text-muted-foreground">
        {filtered ? t("common.empty.filteredBody") : t(`${kind}.empty.body`)}
      </p>
      {filtered ? (
        <Link
          href={hrHref(kind, {
            ...noHrFilters(kind),
            year: filters.year,
            month: filters.month,
            hide: filters.hide,
          })}
          className={cn(outlineLink, "mt-2")}
        >
          {t("common.empty.clear")}
        </Link>
      ) : addLabel ? (
        <Link
          href={hrHref(kind, filters, { dialog: { type: "add" } })}
          scroll={false}
          className={cn(primaryLink, "mt-2")}
        >
          <PlusIcon className="size-4" />
          {addLabel}
        </Link>
      ) : null}
    </div>
  );
}

/** The backend failed: say so and offer the same URL again. */
export function HrError({ kind, filters }: { kind: HrKind; filters: HrFilters }) {
  const t = useTranslations(NS);
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t(`${kind}.error`)}</p>
      <p className="text-sm text-muted-foreground">{t("common.error.body")}</p>
      <Link href={hrHref(kind, filters)} className={cn(primaryLink, "mt-2")}>
        {t("common.error.retry")}
      </Link>
    </section>
  );
}

/** Note after a write (`?notice=`). */
export function HrNoticeBanner({ kind, notice }: { kind: HrKind; notice: HrNotice }) {
  const t = useTranslations(NS);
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

const DELETE_CANCEL_ID = "hr-delete-cancel";

/** "Delete this plan?" over the list (`?delete=<id>`); confirm posts to the delete action. */
export function HrDeleteDialog({
  kind,
  id,
  filters,
}: {
  kind: HrKind;
  id: string;
  filters: HrFilters;
}) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const closeHref = hrHref(kind, filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId={DELETE_CANCEL_ID} dialog="delete">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="hr-delete-title"
        aria-describedby="hr-delete-body"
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
        <h2 id="hr-delete-title" className="text-lg font-bold text-foreground">
          {t(`${kind}.delete.title`)}
        </h2>
        <p id="hr-delete-body" className="text-sm text-muted-foreground">
          {t(`${kind}.delete.body`)}
        </p>
        <form action={deleteHrAction} className="mt-2 flex w-full flex-col gap-2 sm:flex-row">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="kind" value={kind} />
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
