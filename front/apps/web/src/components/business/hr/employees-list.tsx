import { cn } from "@withu/ui";
import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import {
  CheckIcon,
  ColumnsIcon,
  ChevronDownIcon,
  KebabIcon,
  TrashIcon,
} from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import {
  ChevronEndIcon,
  CloseIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
} from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/business/format";
import { deleteEmployeeAction } from "@/lib/business/hr-employees-actions";
import {
  EMPLOYEE_COLUMNS,
  employeesHref,
  noEmployeeFilters,
  toggledEmployeeColumns,
  type EmployeeColumn,
  type EmployeeFilters,
  type EmployeeNotice,
  type EmployeeRow,
  type EmployeesPage,
} from "@/lib/business/hr-employees";
import { pageWindow } from "@/lib/business/query";
import { HrIcon } from "./hr-icons";

/**
 * The employees list (design hr-photos 00 and 03): title, search, columns, add, the table with a
 * menu per row (edit, delete), pages, the delete dialog and the notice after a write. Server
 * components: every choice is a link or a form, so they work without JavaScript.
 */

const menuItem =
  "flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const toolButton =
  "h-11 gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium whitespace-nowrap text-foreground hover:bg-accent";
const headCell =
  "whitespace-nowrap px-4 py-3.5 text-start text-xs font-medium text-muted-foreground";
const bodyCell = "whitespace-nowrap px-4 py-4 text-sm text-muted-foreground";

/** Title of an HR page with its breadcrumb ("الموظفين" under "الموظفين", like the design). */
export function HrPageHeader({ title }: { title: string }) {
  const t = useTranslations("web.business.hr.common");
  return (
    <header className="flex flex-col gap-2">
      <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{title}</h1>
      <nav aria-label={t("breadcrumb")}>
        <ol className="flex items-center gap-2 text-sm text-muted-foreground">
          <li aria-current="page">{title}</li>
        </ol>
      </nav>
    </header>
  );
}

/** Search, columns and the add button. */
export function EmployeesToolbar({ filters }: { filters: EmployeeFilters }) {
  const t = useTranslations("web.business.hr.employees");
  const locale = useLocale();
  const show = (column: EmployeeColumn) => !filters.hide.includes(column);
  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <Form
        action={`/${locale}${employeesHref(noEmployeeFilters)}`}
        role="search"
        className="relative w-full sm:w-[22rem]"
      >
        {filters.hide.length ? (
          <input type="hidden" name="hide" value={filters.hide.join(",")} />
        ) : null}
        <label htmlFor="employees-search" className="sr-only">
          {t("search")}
        </label>
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <input
          id="employees-search"
          type="search"
          name="search"
          maxLength={50}
          defaultValue={filters.search ?? ""}
          placeholder={t("search")}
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
              {t("columns.label")}
              <ChevronDownIcon className="size-4 text-muted-foreground" />
            </>
          }
        >
          <ul className="flex flex-col">
            {EMPLOYEE_COLUMNS.map((column) => (
              <li key={column}>
                <Link
                  href={employeesHref({
                    ...filters,
                    hide: toggledEmployeeColumns(filters.hide, column),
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
                  {t(`columns.${column}`)}
                  <span className="sr-only">
                    {show(column) ? t("columns.shown") : t("columns.hidden")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Dropdown>

        <Link
          href={employeesHref(filters, { dialog: { type: "add" } })}
          scroll={false}
          data-add="employee"
          className={cn(primaryLink, "h-11 px-5")}
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      </div>
    </section>
  );
}

const pageButton =
  "inline-flex size-8 items-center justify-center rounded-md border text-sm font-medium";

function Pager({ list, filters }: { list: EmployeesPage; filters: EmployeeFilters }) {
  const t = useTranslations("web.business.hr");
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
        href={employeesHref({ ...filters, page })}
        aria-label={label}
        className={cn(pageButton, "border-border text-foreground hover:bg-accent")}
      >
        {icon}
      </Link>
    );
  };
  return (
    <div className="flex flex-col items-center gap-3 border-t border-border px-5 py-4 sm:flex-row sm:justify-between lg:px-6">
      <p className="text-xs text-muted-foreground" data-employees-shown>
        {t("employees.shown", { count: list.rows.length, total: list.total })}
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
                  href={employeesHref({ ...filters, page })}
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

/** The list card: title and count, the table (or an empty note) and the pages. */
export function EmployeesCard({
  list,
  filters,
}: {
  list: EmployeesPage;
  filters: EmployeeFilters;
}) {
  const t = useTranslations("web.business.hr.employees");
  return (
    <section
      aria-labelledby="employees-card-title"
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id="employees-card-title" className="text-base font-bold text-foreground">
          {t("title")}
        </h2>
        <span className="text-xs text-muted-foreground" data-employees-total>
          {t("count", { count: list.total })}
        </span>
      </header>
      {list.rows.length === 0 ? (
        <EmployeesEmpty filters={filters} />
      ) : (
        // Scrolls sideways on phones and tablets; from xl up it fits and the menus may overflow.
        <div className="overflow-x-auto xl:overflow-visible">
          <EmployeesTable rows={list.rows} filters={filters} />
        </div>
      )}
      <Pager list={list} filters={filters} />
    </section>
  );
}

function EmployeesTable({ rows, filters }: { rows: EmployeeRow[]; filters: EmployeeFilters }) {
  const t = useTranslations("web.business.hr.employees");
  const show = (column: EmployeeColumn) => !filters.hide.includes(column);
  return (
    <table className="w-full min-w-[50rem] border-collapse">
      <thead className="bg-muted/40">
        <tr>
          {EMPLOYEE_COLUMNS.filter(show).map((column) => (
            <th key={column} scope="col" className={headCell} data-col={column}>
              {t(`columns.${column}`)}
            </th>
          ))}
          <th scope="col" className={cn(headCell, "w-16")}>
            {t("columns.actions")}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} data-row={row.id} className="border-t border-border">
            {show("number") ? (
              <td className={bodyCell}>
                <span dir="ltr" className="font-bold text-primary">
                  {row.number ? `#${row.number}` : "-"}
                </span>
              </td>
            ) : null}
            {show("name") ? (
              <td className={cn(bodyCell, "font-bold text-foreground")} data-cell="name">
                {row.name || "-"}
              </td>
            ) : null}
            {show("jobTitle") ? <td className={bodyCell}>{row.jobTitle || "-"}</td> : null}
            {show("mobile") ? (
              <td className={bodyCell}>
                <span dir="ltr">{row.mobile || "-"}</span>
              </td>
            ) : null}
            {show("gender") ? (
              <td className={bodyCell}>{row.gender ? t(`gender.${row.gender}`) : "-"}</td>
            ) : null}
            {show("birthDate") ? (
              <td className={bodyCell}>
                <span dir="ltr">{formatDay(row.birthDate)}</span>
              </td>
            ) : null}
            <td className={bodyCell}>
              <RowMenu row={row} filters={filters} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RowMenu({ row, filters }: { row: EmployeeRow; filters: EmployeeFilters }) {
  const t = useTranslations("web.business.hr.employees");
  return (
    <Dropdown
      testId={`actions-${row.id}`}
      summaryLabel={t("actionsOf", { name: row.name || row.number || "" })}
      summaryClassName="size-9 justify-center rounded-md text-muted-foreground hover:bg-accent"
      panelClassName="end-0 mt-1"
      summary={<KebabIcon className="size-5" />}
    >
      <ul className="flex flex-col">
        <li>
          <Link
            href={employeesHref(filters, { dialog: { type: "edit", id: row.id } })}
            scroll={false}
            className={menuItem}
            data-action="edit"
          >
            <PencilIcon className="size-4 text-info" />
            {t("edit")}
          </Link>
        </li>
        <li>
          <Link
            href={employeesHref(filters, { dialog: { type: "delete", id: row.id } })}
            scroll={false}
            className={cn(menuItem, "text-destructive")}
            data-action="delete"
          >
            <TrashIcon className="size-4" />
            {t("delete.action")}
          </Link>
        </li>
      </ul>
    </Dropdown>
  );
}

/** No employee to list: a first-time note (with the add button), or a hint to change the search. */
function EmployeesEmpty({ filters }: { filters: EmployeeFilters }) {
  const t = useTranslations("web.business.hr.employees");
  const filtered = Boolean(filters.search);
  return (
    <div data-state="empty" className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="flex size-12 items-center justify-center rounded-lg bg-accent text-primary">
        <HrIcon className="size-6" />
      </span>
      <p className="font-bold text-foreground">
        {filtered ? t("empty.filteredTitle") : t("empty.title")}
      </p>
      <p className="max-w-md text-sm text-muted-foreground">
        {filtered ? t("empty.filteredBody") : t("empty.body")}
      </p>
      {filtered ? (
        <Link
          href={employeesHref({ ...noEmployeeFilters, hide: filters.hide })}
          className={cn(outlineLink, "mt-2")}
        >
          {t("empty.clear")}
        </Link>
      ) : (
        <Link
          href={employeesHref(filters, { dialog: { type: "add" } })}
          scroll={false}
          className={cn(primaryLink, "mt-2")}
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      )}
    </div>
  );
}

/** The backend failed: say so and offer the same URL again. */
export function EmployeesError({ filters }: { filters: EmployeeFilters }) {
  const t = useTranslations("web.business.hr.employees");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t("error.title")}</p>
      <p className="text-sm text-muted-foreground">{t("error.body")}</p>
      <Link href={employeesHref(filters)} className={cn(primaryLink, "mt-2")}>
        {t("error.retry")}
      </Link>
    </section>
  );
}

/** Note after a write (`?notice=`). */
export function EmployeesNotice({ notice }: { notice: EmployeeNotice }) {
  const t = useTranslations("web.business.hr.employees.notice");
  const failed = notice.startsWith("delete_");
  return (
    <p
      role={failed ? "alert" : "status"}
      data-notice={notice}
      className={cn(
        "rounded-xl px-4 py-3 text-sm font-medium",
        failed ? tones.danger : tones.success,
      )}
    >
      {t(notice)}
    </p>
  );
}

const DELETE_CANCEL_ID = "employee-delete-cancel";

/** "Delete this employee?" (design 03) over the list, when the URL has `?delete=`. */
export function EmployeeDeleteDialog({ id, filters }: { id: string; filters: EmployeeFilters }) {
  const t = useTranslations("web.business.hr.employees.delete");
  const tc = useTranslations("web.business.hr.common");
  const locale = useLocale();
  const closeHref = employeesHref(filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId={DELETE_CANCEL_ID} dialog="delete">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="employee-delete-title"
        aria-describedby="employee-delete-body"
        className="relative flex w-full max-w-sm flex-col items-center gap-3 rounded-xl bg-card p-6 text-center text-card-foreground shadow-xl"
      >
        <Link
          href={closeHref}
          scroll={false}
          aria-label={tc("close")}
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
        <h2 id="employee-delete-title" className="text-lg font-bold text-foreground">
          {t("title")}
        </h2>
        <p id="employee-delete-body" className="text-sm text-muted-foreground">
          {t("body")}
        </p>
        <form action={deleteEmployeeAction} className="mt-2 flex w-full flex-col gap-2 sm:flex-row">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="back" value={closeHref} />
          <button
            type="submit"
            data-confirm-delete="true"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-destructive px-4 text-sm font-bold text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {tc("confirm")}
          </button>
          <Link
            id={DELETE_CANCEL_ID}
            href={closeHref}
            scroll={false}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {tc("cancel")}
          </Link>
        </form>
      </div>
    </PromoOverlay>
  );
}
