import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { KebabIcon, TrashIcon } from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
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
} from "@/components/business/customers/list-parts";
import { BankIcon } from "@/components/business/e-invoices/finance-icons";
import { CloseIcon, PencilIcon, PlusIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import {
  BANK_COLUMNS,
  BANK_SEARCH_MAX,
  bankAccountsHref,
  bankListHref,
  noBankFilters,
  toggledBankColumns,
  type BankColumn,
  type BankFilters,
  type BankNotice,
  type BankRecord,
  type BanksPage,
} from "@/lib/business/bank-accounts";
import { deleteBankAccountAction } from "@/lib/business/bank-accounts-actions";

/**
 * The bank accounts list (design business-bank-accounts 0): search, columns, add, the table
 * with a row menu (edit, delete) and the pages; the dialogs (1-3) are opened by the URL.
 */

export function BankToolbar({ filters }: { filters: BankFilters }) {
  const t = useTranslations("web.business.bankAccounts");
  const locale = useLocale();
  const hidden = filters.hide.join(",");
  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      {/* Keyed by the search: after "clear" or any link to the list, the box shows what the
          table is filtered by (an uncontrolled input keeps its old text otherwise). */}
      <ListSearch
        key={filters.q ?? ""}
        action={`/${locale}${bankAccountsHref}`}
        id="bank-search"
        name="q"
        value={filters.q}
        label={t("search")}
        maxLength={BANK_SEARCH_MAX}
        keep={hidden === noBankFilters.hide.join(",") ? {} : { hide: hidden }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <ColumnsMenu
          columns={BANK_COLUMNS.map((column) => ({
            key: column,
            label: t(`columns.${column}`),
            shown: !filters.hide.includes(column),
            href: bankListHref({ ...filters, hide: toggledBankColumns(filters.hide, column) }),
          }))}
        />
        <Link
          href={bankListHref(filters, { dialog: { type: "add" } })}
          scroll={false}
          data-add="bank-account"
          className={cn(primaryLink, "h-11 px-5")}
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      </div>
    </section>
  );
}

function RowMenu({ row, filters }: { row: BankRecord; filters: BankFilters }) {
  const t = useTranslations("web.business.bankAccounts.actions");
  return (
    <Dropdown
      testId={`bank-${row.id}`}
      summaryLabel={t("menu", { name: row.bankName ?? row.accountNumber ?? "" })}
      summaryClassName="size-9 justify-center rounded-md text-muted-foreground hover:bg-accent"
      panelClassName="end-0 mt-1"
      summary={<KebabIcon className="size-5" />}
    >
      <ul className="flex flex-col">
        <li>
          <Link
            href={bankListHref(filters, { dialog: { type: "edit", id: row.id } })}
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
            href={bankListHref(filters, { dialog: { type: "delete", id: row.id } })}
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

export function BankTable({ list, filters }: { list: BanksPage; filters: BankFilters }) {
  const t = useTranslations("web.business.bankAccounts");
  const columns = BANK_COLUMNS.filter((column) => !filters.hide.includes(column));
  const cells: Record<BankColumn, (row: BankRecord) => React.ReactNode> = {
    bankName: (row) => <span className="font-bold text-foreground">{row.bankName ?? "-"}</span>,
    accountName: (row) => (
      <span className="font-bold text-foreground">{row.accountName ?? "-"}</span>
    ),
    accountNumber: (row) => (
      <span dir="ltr" className="text-foreground">
        {row.accountNumber ?? "-"}
      </span>
    ),
    iban: (row) => <span dir="ltr">{row.iban ?? "-"}</span>,
  };
  return (
    <table className="w-full min-w-[48rem] border-collapse" data-table="bank-accounts">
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
          <tr key={row.id} className="border-t border-border" data-row={row.id}>
            <td className={bodyCell}>
              <NumberCell number={row.number} />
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

export function BankCard({ list, filters }: { list: BanksPage; filters: BankFilters }) {
  const t = useTranslations("web.business.bankAccounts");
  const tc = useTranslations("web.business.pricing.common.filters");
  return (
    <ListCard
      id="bank-accounts"
      title={t("title")}
      count={t("count", { count: list.total })}
      footer={
        <Pager
          page={list.page}
          lastPage={list.lastPage}
          shown={t("shown", { count: list.rows.length, total: list.total })}
          hrefOf={(page) => bankListHref({ ...filters, page })}
        />
      }
    >
      {list.rows.length === 0 ? (
        <ListEmpty
          icon={<BankIcon className="size-6" />}
          title={filters.q ? t("empty.filteredTitle") : t("empty.title")}
          body={filters.q ? t("empty.filteredBody") : t("empty.body")}
          action={
            filters.q ? (
              <Link
                href={bankListHref({ ...noBankFilters, hide: filters.hide })}
                className={cn(outlineLink, "mt-2")}
              >
                {tc("clear")}
              </Link>
            ) : (
              <Link
                href={bankListHref(filters, { dialog: { type: "add" } })}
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
          <BankTable list={list} filters={filters} />
        </div>
      )}
    </ListCard>
  );
}

export function BankError({ filters }: { filters: BankFilters }) {
  const t = useTranslations("web.business.bankAccounts");
  return <ListError title={t("error")} retryHref={bankListHref(filters)} />;
}

export function BankNoticeBanner({ notice }: { notice: BankNotice }) {
  const t = useTranslations("web.business.bankAccounts.notice");
  return (
    <NoticeBanner
      notice={notice}
      failed={notice === "delete_failed" || notice === "not_found"}
      text={t(notice)}
    />
  );
}

const DELETE_CANCEL_ID = "bank-delete-cancel";

/** "Delete this bank account?" (design 3); the confirm button posts to the delete action. */
export function BankDeleteDialog({ id, filters }: { id: string; filters: BankFilters }) {
  const t = useTranslations("web.business.bankAccounts.delete");
  const tc = useTranslations("web.business.pricing.common.dialog");
  const locale = useLocale();
  const closeHref = bankListHref(filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId={DELETE_CANCEL_ID} dialog="delete">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="bank-delete-title"
        aria-describedby="bank-delete-body"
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
        <h2 id="bank-delete-title" className="text-lg font-bold text-foreground">
          {t("title")}
        </h2>
        <p id="bank-delete-body" className="text-sm text-muted-foreground">
          {t("body")}
        </p>
        <form
          action={deleteBankAccountAction}
          className="mt-2 flex w-full flex-col gap-2 sm:flex-row"
        >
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
