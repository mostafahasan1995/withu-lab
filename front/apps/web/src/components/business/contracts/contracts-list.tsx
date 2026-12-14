import { cn } from "@withu/ui";
import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { DrawerKeys } from "@/components/business/bookings/drawer-keys";
import {
  ChevronEndIcon,
  CloseIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
} from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import {
  CONTRACT_COLUMNS,
  CONTRACT_SORTS,
  contractsHref,
  editContractHref,
  hasContractSearch,
  newContractHref,
  noContractFilters,
  toggledColumns,
  type ContractFilters,
  type ContractNotice,
  type ContractRow,
  type ContractsList,
  type ContractStatus,
} from "@/lib/business/contracts";
import { deleteContractAction } from "@/lib/business/contracts-actions";
import { pageWindow } from "@/lib/business/query";
import { businessRoutes } from "@/lib/business/routes";
import {
  CheckIcon,
  ChevronDownIcon,
  ColumnsIcon,
  ContractIcon,
  KebabIcon,
  TrashIcon,
} from "./contract-icons";
import { Dropdown } from "./dropdown";
import { StatusSwitch } from "./status-switch";

const menuItem =
  "flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const toolButton =
  "h-11 gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium whitespace-nowrap text-foreground hover:bg-accent";

/**
 * Search by contract number (a GET form), the sort and columns menus, and "Add contract".
 * Every choice is a URL search param, so the list renders on the server.
 */
export function ContractsToolbar({ filters }: { filters: ContractFilters }) {
  const t = useTranslations("web.business.contracts");
  const locale = useLocale();
  const show = (column: (typeof CONTRACT_COLUMNS)[number]) => !filters.hide.includes(column);

  return (
    <section
      aria-label={t("filters.label")}
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Form
          action={`/${locale}${businessRoutes.contracts}`}
          role="search"
          className="relative w-full sm:w-80"
        >
          {filters.status ? <input type="hidden" name="status" value={filters.status} /> : null}
          {filters.sort !== "newest" ? (
            <input type="hidden" name="sort" value={filters.sort} />
          ) : null}
          {filters.hide.length ? (
            <input type="hidden" name="hide" value={filters.hide.join(",")} />
          ) : null}
          <label htmlFor="contracts-search" className="sr-only">
            {t("filters.search")}
          </label>
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <input
            id="contracts-search"
            type="search"
            name="search"
            maxLength={50}
            defaultValue={filters.search ?? ""}
            placeholder={t("filters.searchPlaceholder")}
            className="h-11 w-full rounded-lg border border-border bg-card ps-10 pe-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </Form>

        <Dropdown
          testId="sort"
          summaryLabel={t("sort.label")}
          summaryClassName={toolButton}
          panelClassName="start-0"
          summary={
            <>
              {t(`sort.${filters.sort}`)}
              <ChevronDownIcon className="size-4 text-muted-foreground" />
            </>
          }
        >
          <ul className="flex flex-col">
            {CONTRACT_SORTS.map((sort) => (
              <li key={sort}>
                <Link
                  href={contractsHref({ ...filters, sort, page: 1 })}
                  aria-current={filters.sort === sort ? "true" : undefined}
                  data-sort={sort}
                  className={menuItem}
                >
                  <span className="flex-1">{t(`sort.${sort}`)}</span>
                  {filters.sort === sort ? <CheckIcon className="size-4 text-primary" /> : null}
                </Link>
              </li>
            ))}
          </ul>
        </Dropdown>
      </div>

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
            {CONTRACT_COLUMNS.map((column) => (
              <li key={column}>
                <Link
                  href={contractsHref({ ...filters, hide: toggledColumns(filters.hide, column) })}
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

        <Link href={newContractHref} className={cn(primaryLink, "h-11 px-5")}>
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      </div>
    </section>
  );
}

const pageButton =
  "inline-flex size-8 items-center justify-center rounded-md border text-sm font-medium";

/** "Showing 4 of 4 contracts" and the page links (always shown, like the design). */
function ContractsFooter({ list, filters }: { list: ContractsList; filters: ContractFilters }) {
  const t = useTranslations("web.business.contracts");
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
        href={contractsHref({ ...filters, page })}
        aria-label={label}
        className={cn(pageButton, "border-border text-foreground hover:bg-accent")}
      >
        {icon}
      </Link>
    );
  };

  return (
    <div className="flex flex-col items-center gap-3 border-t border-border px-5 py-4 sm:flex-row sm:justify-between lg:px-6">
      <p className="text-xs text-muted-foreground" data-contracts-shown>
        {t("shown", { count: list.rows.length, total: list.total })}
      </p>
      <nav aria-label={t("pagination.label")} className="flex items-center gap-1">
        {edge(list.page - 1, t("pagination.previous"), list.page <= 1, true)}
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
                  href={contractsHref({ ...filters, page })}
                  aria-label={t("pagination.page", { page })}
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
        {edge(list.page + 1, t("pagination.next"), list.page >= list.lastPage, false)}
      </nav>
    </div>
  );
}

/** Kebab menu of a row: edit, or open the delete dialog. */
function RowActions({ row, filters }: { row: ContractRow; filters: ContractFilters }) {
  const t = useTranslations("web.business.contracts");
  return (
    <Dropdown
      testId={`actions-${row.id}`}
      summaryLabel={t("actions.label", { name: row.name })}
      summaryClassName="size-9 justify-center rounded-md text-muted-foreground hover:bg-accent"
      panelClassName="end-0 mt-1"
      summary={<KebabIcon className="size-5" />}
    >
      <ul className="flex flex-col">
        <li>
          <Link href={editContractHref(row.id)} className={menuItem} data-action="edit">
            <PencilIcon className="size-4 text-info" />
            {t("actions.edit")}
          </Link>
        </li>
        <li>
          <Link
            href={contractsHref(filters, { remove: row.id })}
            scroll={false}
            className={cn(menuItem, "text-destructive")}
            data-action="delete"
          >
            <TrashIcon className="size-4" />
            {t("actions.delete")}
          </Link>
        </li>
      </ul>
    </Dropdown>
  );
}

const tabsOf: (ContractStatus | null)[] = [null, "active", "inactive"];

/** The contracts card: title and count, status tabs, the table (or an empty note) and pages. */
export function ContractsTable({
  list,
  filters,
}: {
  list: ContractsList;
  filters: ContractFilters;
}) {
  const t = useTranslations("web.business.contracts");
  const back = contractsHref(filters);
  const show = (column: (typeof CONTRACT_COLUMNS)[number]) => !filters.hide.includes(column);
  const head = "whitespace-nowrap px-4 py-3.5 text-start text-xs font-medium text-muted-foreground";
  const cell = "px-4 py-4 text-sm text-muted-foreground";

  return (
    <section
      aria-labelledby="contracts-card-title"
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id="contracts-card-title" className="text-base font-bold text-foreground">
          {t("title")}
        </h2>
        <span className="text-xs text-muted-foreground" data-contracts-total>
          {t("count", { count: list.total })}
        </span>
      </header>

      <nav aria-label={t("filters.status")} className="overflow-x-auto px-5 lg:px-6">
        {/* tab-bar: the underline slides to the new status (packages/theme/interaction.css). */}
        <ul className="tab-bar tab-bar-line flex w-max gap-6">
          {tabsOf.map((status) => {
            const active = filters.status === status;
            return (
              <li key={status ?? "all"}>
                <Link
                  href={contractsHref({ ...filters, status, page: 1 })}
                  aria-current={active ? "page" : undefined}
                  data-status-tab={status ?? "all"}
                  className={cn(
                    "inline-flex h-12 items-center text-sm whitespace-nowrap",
                    active
                      ? "font-bold text-primary"
                      : "font-medium text-muted-foreground hover:text-foreground",
                  )}
                >
                  {status ? t(`status.${status}`) : t("filters.all")}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Re-mounted per status, so the new rows fade in. */}
      <div key={filters.status ?? "all"} className="tab-panel" data-tab-panel>
        {list.rows.length === 0 ? (
          <ContractsEmpty filters={filters} />
        ) : (
          // Scrolls sideways on phones; from lg up it fits, and the row menus may overflow it.
          <div className="overflow-x-auto lg:overflow-visible">
            <table className="w-full min-w-[40rem] border-collapse">
              <thead className="bg-muted">
                <tr>
                  {show("number") ? (
                    <th scope="col" className={cn(head, "ps-5 lg:ps-6")}>
                      {t("columns.number")}
                    </th>
                  ) : null}
                  {show("name") ? (
                    <th scope="col" className={head}>
                      {t("columns.name")}
                    </th>
                  ) : null}
                  {show("description") ? (
                    <th scope="col" className={head}>
                      {t("columns.description")}
                    </th>
                  ) : null}
                  {show("status") ? (
                    <th scope="col" className={head}>
                      {t("columns.status")}
                    </th>
                  ) : null}
                  <th scope="col" className={cn(head, "w-20 pe-5 lg:pe-6")}>
                    {t("columns.actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.rows.map((row) => (
                  <tr
                    key={row.id}
                    data-contract={row.id}
                    className="border-b border-border last:border-b-0"
                  >
                    {show("number") ? (
                      <td className={cn(cell, "ps-5 whitespace-nowrap lg:ps-6")}>
                        <span dir="ltr" className="font-bold text-primary">
                          {row.number ? `#${row.number}` : "-"}
                        </span>
                      </td>
                    ) : null}
                    {show("name") ? (
                      <td className={cn(cell, "font-medium text-foreground")}>{row.name}</td>
                    ) : null}
                    {show("description") ? (
                      <td className={cn(cell, "max-w-80")}>
                        <span className="line-clamp-2">{row.description}</span>
                      </td>
                    ) : null}
                    {show("status") ? (
                      <td className={cell}>
                        <StatusSwitch
                          id={row.id}
                          active={row.active}
                          back={back}
                          label={t("statusSwitch", { name: row.name })}
                        />
                      </td>
                    ) : null}
                    <td className={cn(cell, "pe-5 lg:pe-6")}>
                      <RowActions row={row} filters={filters} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ContractsFooter list={list} filters={filters} />
    </section>
  );
}

/** No contract to list: a first-time note with the add button, or a hint to change the search. */
export function ContractsEmpty({ filters }: { filters: ContractFilters }) {
  const t = useTranslations("web.business.contracts");
  const filtered = hasContractSearch(filters);
  return (
    <div data-state="empty" className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="flex size-12 items-center justify-center rounded-lg bg-accent text-primary">
        <ContractIcon className="size-6" />
      </span>
      <p className="font-bold text-foreground">
        {filtered ? t("empty.filteredTitle") : t("empty.title")}
      </p>
      <p className="max-w-md text-sm text-muted-foreground">
        {filtered ? t("empty.filteredBody") : t("empty.body")}
      </p>
      {filtered ? (
        <Link
          href={contractsHref({ ...noContractFilters, sort: filters.sort, hide: filters.hide })}
          className={cn(outlineLink, "mt-2")}
        >
          {t("filters.clear")}
        </Link>
      ) : (
        <Link href={newContractHref} className={cn(primaryLink, "mt-2")}>
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      )}
    </div>
  );
}

/** The backend failed: say so and offer the same URL again. */
export function ContractsError({ filters }: { filters: ContractFilters }) {
  const t = useTranslations("web.business.contracts.error");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t("title")}</p>
      <p className="text-sm text-muted-foreground">{t("body")}</p>
      <Link href={contractsHref(filters)} className={cn(primaryLink, "mt-2")}>
        {t("retry")}
      </Link>
    </section>
  );
}

/** Note after a write (`?notice=`). */
export function ContractNoticeBanner({ notice }: { notice: ContractNotice }) {
  const t = useTranslations("web.business.contracts.notice");
  const failed = notice.endsWith("_failed");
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

export const DELETE_CANCEL_ID = "contract-delete-cancel";

/**
 * "Delete this contract?" over the list. Rendered on the server when the URL has `?delete=`;
 * the confirm button posts to the delete action, the backdrop, ✕ and cancel are links back.
 */
export function DeleteDialog({ id, filters }: { id: string; filters: ContractFilters }) {
  const t = useTranslations("web.business.contracts.delete");
  const locale = useLocale();
  const closeHref = contractsHref(filters);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" data-dialog="delete">
      <Link
        href={closeHref}
        scroll={false}
        tabIndex={-1}
        aria-hidden="true"
        className="absolute inset-0 bg-scrim/40 backdrop-blur-sm"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="contract-delete-title"
        aria-describedby="contract-delete-body"
        className="relative flex w-full max-w-sm flex-col items-center gap-3 rounded-xl bg-card p-6 text-center text-card-foreground shadow-xl"
      >
        <Link
          href={closeHref}
          scroll={false}
          aria-label={t("close")}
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
        <h2 id="contract-delete-title" className="text-lg font-bold text-foreground">
          {t("title")}
        </h2>
        <p id="contract-delete-body" className="text-sm text-muted-foreground">
          {t("body")}
        </p>
        <form action={deleteContractAction} className="mt-2 flex w-full flex-col gap-2 sm:flex-row">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="contractId" value={id} />
          <input type="hidden" name="back" value={closeHref} />
          <button
            type="submit"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-destructive px-4 text-sm font-bold text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("confirm")}
          </button>
          <Link
            id={DELETE_CANCEL_ID}
            href={closeHref}
            scroll={false}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("cancel")}
          </Link>
        </form>
      </div>
      <DrawerKeys closeHref={closeHref} focusId={DELETE_CANCEL_ID} />
    </div>
  );
}
