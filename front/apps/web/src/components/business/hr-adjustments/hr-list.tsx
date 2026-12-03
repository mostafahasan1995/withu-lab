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
import { deleteHrAdjustmentAction } from "@/lib/business/hr-adjustments-actions";
import {
  HR_ADJUST_COLUMNS,
  hrAdjustHref,
  hrAdjustRoutes,
  noHrAdjustFilters,
  toggledHrAdjustColumns,
  type HrAdjustColumn,
  type HrAdjustFilters,
  type HrAdjustKind,
  type HrAdjustNotice,
  type HrAdjustPage,
} from "@/lib/business/hr-adjustments";
import { pageWindow } from "@/lib/business/query";
import { ExportMenu, type ExportTable } from "./export-menu";
import { AdvanceIcon, GiftIcon, MinusCoinIcon } from "./hr-icons";

/**
 * Parts shared by the bonuses, deductions and advances lists (designs hr-bonuses / -deductions /
 * -advances, screen 03): the page title, the toolbar (search, columns, add, ⋮ print / Excel /
 * copy), the card with its pages, the empty / error states, the notice and the delete dialog.
 * Server components: every choice is a link or a form, so they work without JavaScript (the
 * export menu needs it).
 */

const menuItem =
  "flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const toolButton =
  "h-11 gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium whitespace-nowrap text-foreground hover:bg-accent";

/** Title and breadcrumb of a list ("المكافآت"). */
export function HrPageHeader({ kind }: { kind: HrAdjustKind }) {
  const t = useTranslations("web.business.hrAdjustments");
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

/** Search on one side; columns, add and the ⋮ export menu on the other (design 03). */
export function HrToolbar({
  kind,
  filters,
  exportTable,
}: {
  kind: HrAdjustKind;
  filters: HrAdjustFilters;
  /** The rows of the page, for print / Excel / copy; none when the list failed. */
  exportTable: ExportTable | null;
}) {
  const t = useTranslations("web.business.hrAdjustments");
  const locale = useLocale();
  const show = (column: HrAdjustColumn) => !filters.hide.includes(column);

  return (
    <section
      aria-label={t(`${kind}.filtersLabel`)}
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between print:hidden"
    >
      <Form
        action={`/${locale}${hrAdjustRoutes[kind]}`}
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
            {HR_ADJUST_COLUMNS[kind].map((column) => (
              <li key={column}>
                <Link
                  href={hrAdjustHref(kind, {
                    ...filters,
                    hide: toggledHrAdjustColumns(kind, filters.hide, column),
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
                  {t(`${kind}.columns.${column}`)}
                  <span className="sr-only">
                    {show(column) ? t("common.columns.shown") : t("common.columns.hidden")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Dropdown>

        <Link
          href={hrAdjustHref(kind, filters, { dialog: { type: "add" } })}
          scroll={false}
          data-add={kind}
          className={cn(primaryLink, "h-11 px-5")}
        >
          <PlusIcon className="size-4" />
          {t("common.add")}
        </Link>

        {exportTable ? <ExportMenu kind={kind} table={exportTable} /> : null}
      </div>
    </section>
  );
}

const pageButton =
  "inline-flex size-8 items-center justify-center rounded-md border text-sm font-medium";

/** "Showing 4 of 4 bonuses" and the page links (always shown, like the design). */
function HrFooter({
  kind,
  list,
  filters,
}: {
  kind: HrAdjustKind;
  list: HrAdjustPage<unknown>;
  filters: HrAdjustFilters;
}) {
  const t = useTranslations("web.business.hrAdjustments");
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
        href={hrAdjustHref(kind, { ...filters, page })}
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
                  href={hrAdjustHref(kind, { ...filters, page })}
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

/** The list card: its title, the table (or an empty note) and the pages. */
export function HrCard({
  kind,
  list,
  filters,
  children,
}: {
  kind: HrAdjustKind;
  list: HrAdjustPage<unknown>;
  filters: HrAdjustFilters;
  /** The table (only drawn when there are rows). */
  children: ReactNode;
}) {
  const t = useTranslations("web.business.hrAdjustments");
  return (
    <section
      aria-labelledby={`${kind}-card-title`}
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm print:border-0 print:shadow-none"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id={`${kind}-card-title`} className="text-base font-bold text-foreground">
          {t(`${kind}.title`)}
        </h2>
      </header>

      {list.rows.length === 0 ? (
        <HrEmpty kind={kind} filters={filters} />
      ) : (
        // Scrolls sideways on phones and tablets; from xl up it fits and the menus may overflow.
        <div className="overflow-x-auto xl:overflow-visible">{children}</div>
      )}

      <HrFooter kind={kind} list={list} filters={filters} />
    </section>
  );
}

const iconOf = { bonuses: GiftIcon, deductions: MinusCoinIcon, advances: AdvanceIcon };

/** No row to list: a first-time note (with the add button), or a hint to change the search. */
function HrEmpty({ kind, filters }: { kind: HrAdjustKind; filters: HrAdjustFilters }) {
  const t = useTranslations("web.business.hrAdjustments");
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
          href={hrAdjustHref(kind, { ...noHrAdjustFilters, hide: filters.hide })}
          className={cn(outlineLink, "mt-2")}
        >
          {t("common.empty.clear")}
        </Link>
      ) : (
        <Link
          href={hrAdjustHref(kind, filters, { dialog: { type: "add" } })}
          scroll={false}
          className={cn(primaryLink, "mt-2")}
        >
          <PlusIcon className="size-4" />
          {t(`${kind}.addTitle`)}
        </Link>
      )}
    </div>
  );
}

/** The backend failed: say so and offer the same URL again. */
export function HrError({ kind, filters }: { kind: HrAdjustKind; filters: HrAdjustFilters }) {
  const t = useTranslations("web.business.hrAdjustments");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t(`${kind}.error`)}</p>
      <p className="text-sm text-muted-foreground">{t("common.error.body")}</p>
      <Link href={hrAdjustHref(kind, filters)} className={cn(primaryLink, "mt-2")}>
        {t("common.error.retry")}
      </Link>
    </section>
  );
}

/** Note after a write (`?notice=`). */
export function HrNoticeBanner({ kind, notice }: { kind: HrAdjustKind; notice: HrAdjustNotice }) {
  const t = useTranslations("web.business.hrAdjustments");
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

/**
 * "Are you sure you want to delete the bonus?" (design 02) over the list, when the URL has
 * `?delete=<id>`. The confirm button posts to the delete action.
 */
export function HrDeleteDialog({
  kind,
  id,
  filters,
}: {
  kind: HrAdjustKind;
  id: string;
  filters: HrAdjustFilters;
}) {
  const t = useTranslations("web.business.hrAdjustments");
  const locale = useLocale();
  const closeHref = hrAdjustHref(kind, filters);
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
        <form
          action={deleteHrAdjustmentAction}
          className="mt-2 flex w-full flex-col gap-2 sm:flex-row"
        >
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
