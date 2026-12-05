import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { KebabIcon, TrashIcon } from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { CloseIcon, PencilIcon, PlusIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import {
  CUSTOMER_COLUMNS,
  CUSTOMER_SEARCH_MAX,
  customerHref,
  customersHref,
  customersListHref,
  noCustomerFilters,
  toggledCustomerColumns,
  type CustomerColumn,
  type CustomerFilters,
  type CustomerNotice,
  type CustomerRecord,
  type CustomersPage,
} from "@/lib/business/customers";
import { deleteCustomerAction } from "@/lib/business/customers-actions";
import { CustomersIcon, ListIcon } from "./customer-icons";
import {
  bodyCell,
  ColumnsMenu,
  headCell,
  ListCard,
  ListEmpty,
  ListError,
  ListSearch,
  menuItem,
  NoticeBanner,
  NumberCell,
  Pager,
} from "./list-parts";

/**
 * The customer list (design business-customers 04): search, columns, add, the table with a
 * row menu (details, edit, delete) and the pages; the dialogs are opened by the URL.
 */

export function CustomersToolbar({ filters }: { filters: CustomerFilters }) {
  const t = useTranslations("web.business.customers");
  const locale = useLocale();
  const shown = (column: CustomerColumn) => !filters.hide.includes(column);
  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <ListSearch
        action={`/${locale}${customersHref}`}
        id="customers-search"
        name="q"
        value={filters.q}
        label={t("search")}
        maxLength={CUSTOMER_SEARCH_MAX}
        keep={filters.hide.length ? { hide: filters.hide.join(",") } : {}}
      />
      <div className="flex flex-wrap items-center gap-3">
        <ColumnsMenu
          columns={CUSTOMER_COLUMNS.map((column) => ({
            key: column,
            label: t(`columns.${column}`),
            shown: shown(column),
            href: customersListHref({
              ...filters,
              hide: toggledCustomerColumns(filters.hide, column),
            }),
          }))}
        />
        <Link
          href={customersListHref(filters, { dialog: { type: "add" } })}
          scroll={false}
          data-add="customer"
          className={cn(primaryLink, "h-11 px-5")}
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      </div>
    </section>
  );
}

const identityTypeKey = (row: CustomerRecord) => row.identityType ?? null;

/** Kebab menu of a row: details, edit, delete (a record without an account has none). */
function RowMenu({ row, filters }: { row: CustomerRecord; filters: CustomerFilters }) {
  const t = useTranslations("web.business.customers.actions");
  const id = row.accountId;
  if (!id) return null;
  return (
    <Dropdown
      testId={`customer-${id}`}
      summaryLabel={t("menu", { name: row.name ?? row.phone ?? "" })}
      summaryClassName="size-9 justify-center rounded-md text-muted-foreground hover:bg-accent"
      panelClassName="end-0 mt-1"
      summary={<KebabIcon className="size-5" />}
    >
      <ul className="flex flex-col">
        <li>
          <Link href={customerHref(id)} className={menuItem} data-action="details">
            <ListIcon className="size-4 text-foreground" />
            {t("details")}
          </Link>
        </li>
        <li>
          <Link
            href={customersListHref(filters, { dialog: { type: "edit", id } })}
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
            href={customersListHref(filters, { dialog: { type: "delete", id } })}
            scroll={false}
            className={cn(menuItem, "text-destructive")}
            data-action="delete"
          >
            <TrashIcon className="size-4" />
            {t("delete")}
          </Link>
        </li>
      </ul>
    </Dropdown>
  );
}

export function CustomersTable({
  list,
  filters,
}: {
  list: CustomersPage;
  filters: CustomerFilters;
}) {
  const t = useTranslations("web.business.customers");
  const shown = (column: CustomerColumn) => !filters.hide.includes(column);
  const cells: Record<CustomerColumn, (row: CustomerRecord) => React.ReactNode> = {
    name: (row) => <span className="font-bold text-foreground">{row.name ?? "-"}</span>,
    identityType: (row) => {
      const key = identityTypeKey(row);
      return key ? t(`identityTypes.${key}`) : "-";
    },
    identity: (row) => <span dir="ltr">{row.identity ?? "-"}</span>,
    nationality: (row) => row.nationality ?? "-",
    phone: (row) => <span dir="ltr">{row.phone ?? "-"}</span>,
    company: (row) => row.company ?? "-",
  };
  const columns = CUSTOMER_COLUMNS.filter(shown);
  return (
    <table className="w-full min-w-[56rem] border-collapse" data-table="customers">
      <thead className="bg-muted/50">
        <tr>
          <th scope="col" className={headCell}>
            {t("columns.number")}
          </th>
          {columns.map((column) => (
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
        {list.rows.map((row) => (
          <tr
            key={row.id}
            className="border-t border-border"
            data-customer-row={row.accountId ?? row.id}
          >
            <td className={bodyCell}>
              {row.accountId ? (
                <Link href={customerHref(row.accountId)} className="hover:underline">
                  <NumberCell number={row.number} />
                </Link>
              ) : (
                <NumberCell number={row.number} />
              )}
            </td>
            {columns.map((column) => (
              <td key={column} className={bodyCell} data-col={column}>
                {cells[column](row)}
              </td>
            ))}
            <td className={bodyCell}>
              <RowMenu row={row} filters={filters} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The card: count, the table (or an empty note) and the pages. */
export function CustomersCard({
  list,
  filters,
}: {
  list: CustomersPage;
  filters: CustomerFilters;
}) {
  const t = useTranslations("web.business.customers");
  const tc = useTranslations("web.business.pricing.common.filters");
  return (
    <ListCard
      id="customers"
      title={t("title")}
      count={t("count", { count: list.total })}
      footer={
        <Pager
          page={list.page}
          lastPage={list.lastPage}
          shown={t("shown", { count: list.rows.length, total: list.total })}
          hrefOf={(page) => customersListHref({ ...filters, page })}
        />
      }
    >
      {list.rows.length === 0 ? (
        <ListEmpty
          icon={<CustomersIcon className="size-6" />}
          title={filters.q ? t("empty.filteredTitle") : t("empty.title")}
          body={filters.q ? t("empty.filteredBody") : t("empty.body")}
          action={
            filters.q ? (
              <Link
                href={customersListHref({ ...noCustomerFilters, hide: filters.hide })}
                className={cn(outlineLink, "mt-2")}
              >
                {tc("clear")}
              </Link>
            ) : (
              <Link
                href={customersListHref(filters, { dialog: { type: "add" } })}
                scroll={false}
                className={cn(primaryLink, "mt-2")}
              >
                <PlusIcon className="size-4" />
                {t("add")}
              </Link>
            )
          }
        />
      ) : (
        // Scrolls sideways on phones and tablets; from xl up it fits and the menus may overflow.
        <div className="overflow-x-auto xl:overflow-visible">
          <CustomersTable list={list} filters={filters} />
        </div>
      )}
    </ListCard>
  );
}

export function CustomersError({ filters }: { filters: CustomerFilters }) {
  const t = useTranslations("web.business.customers");
  return <ListError title={t("error")} retryHref={customersListHref(filters)} />;
}

export function CustomersNotice({ notice }: { notice: CustomerNotice }) {
  const t = useTranslations("web.business.customers.notice");
  return (
    <NoticeBanner
      notice={notice}
      failed={notice === "delete_failed" || notice === "not_found"}
      text={t(notice)}
    />
  );
}

const DELETE_CANCEL_ID = "customer-delete-cancel";

/** "Delete this customer?" (design 02); the confirm button posts to the delete action. */
export function CustomerDeleteDialog({ id, filters }: { id: string; filters: CustomerFilters }) {
  const t = useTranslations("web.business.customers.delete");
  const tc = useTranslations("web.business.pricing.common.dialog");
  const locale = useLocale();
  const closeHref = customersListHref(filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId={DELETE_CANCEL_ID} dialog="delete">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="customer-delete-title"
        aria-describedby="customer-delete-body"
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
        <h2 id="customer-delete-title" className="text-lg font-bold text-foreground">
          {t("title")}
        </h2>
        <p id="customer-delete-body" className="text-sm text-muted-foreground">
          {t("body")}
        </p>
        <form action={deleteCustomerAction} className="mt-2 flex w-full flex-col gap-2 sm:flex-row">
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
