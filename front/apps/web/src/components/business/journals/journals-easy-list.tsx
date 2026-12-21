import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { KebabIcon } from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { ExportMenu } from "@/components/business/hr-records/export-menu";
import { PencilIcon, PlusIcon } from "@/components/business/icons";
import {
  ColumnsMenu,
  EmptyState,
  ErrorCard,
  NoticeBar,
  Pager,
  SearchBox,
  bodyCell,
  headCell,
  menuItem,
} from "@/components/business/purchases/list-parts";
import { JournalIcon } from "@/components/business/shell/nav-icons";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/business/format";
import {
  EASY_COLUMNS,
  JOURNALS_EASY_PATH,
  easyHref,
  noEasyFilters,
  toggledEasyColumns,
  type EasyColumn,
  type EasyFilters,
  type EasyNotice,
  type EasyPage,
  type JournalEasyRow,
} from "@/lib/business/journals-easy";

/**
 * The easy journals list (design A24 السهلة): search, columns, add, the ⋮ export menu
 * (print / Excel / copy), the table and an edit action per row. Server components: every choice
 * is a link or a form. There is no delete (the backend has no easy-journal delete).
 */

const NS = "web.business.entriesCustody.journalsEasy";

function cellText(
  row: JournalEasyRow,
  column: EasyColumn,
  t: (key: string) => string,
  money: (value: number | null) => string,
): string {
  switch (column) {
    case "number":
      return row.number || "-";
    case "type":
      return row.type ? t(`types.${row.type}`) : "-";
    case "from":
      return row.fromName || "-";
    case "to":
      return row.toName || "-";
    case "description":
      return row.description || "-";
    case "date":
      return formatDay(row.date);
    case "amount":
      return money(row.amount);
  }
}

function useMoney() {
  const t = useTranslations(NS);
  return (value: number | null) => (value === null ? "-" : `${value.toFixed(2)} ${t("currency")}`);
}

export function JournalsEasyToolbar({
  filters,
  rows,
}: {
  filters: EasyFilters;
  rows: JournalEasyRow[];
}) {
  const t = useTranslations(NS);
  const money = useMoney();
  const shown = EASY_COLUMNS.filter((c) => !filters.hide.includes(c));
  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
    >
      <SearchBox
        id="journals-easy-search"
        action={JOURNALS_EASY_PATH}
        value={filters.search}
        hide={filters.hide}
      />
      <div className="flex flex-wrap items-center gap-3">
        <ColumnsMenu
          columns={EASY_COLUMNS}
          hidden={filters.hide}
          label={(column) => t(`columns.${column}`)}
          hrefOf={(column) =>
            easyHref({ ...filters, hide: toggledEasyColumns(filters.hide, column) })
          }
        />
        <Link
          href={easyHref(filters, { dialog: { type: "add" } })}
          scroll={false}
          data-add="journal-easy"
          className={cn(primaryLink, "h-11 px-5")}
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
        <ExportMenu
          head={shown.map((c) => t(`columns.${c}`))}
          body={rows.map((row) => shown.map((c) => cellText(row, c, t, money)))}
          fileName="journals-easy"
          labels={{
            menu: t("export.menu"),
            print: t("export.print"),
            excel: t("export.excel"),
            copy: t("export.copy"),
            copied: t("export.copied"),
          }}
        />
      </div>
    </section>
  );
}

export function JournalsEasyCard({ list, filters }: { list: EasyPage; filters: EasyFilters }) {
  const t = useTranslations(NS);
  const filtered = Boolean(filters.search);
  return (
    <section
      aria-labelledby="journals-easy-card-title"
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id="journals-easy-card-title" className="text-base font-bold text-foreground">
          {t("title")}
        </h2>
        <span className="text-xs text-muted-foreground" data-journals-easy-total>
          {t("count", { count: list.total })}
        </span>
      </header>
      {list.rows.length === 0 ? (
        <EmptyState
          icon={<JournalIcon className="size-6" />}
          title={filtered ? t("empty.filteredTitle") : t("empty.title")}
          body={filtered ? t("empty.filteredBody") : t("empty.body")}
          action={
            filtered ? (
              <Link
                href={easyHref({ ...noEasyFilters, hide: filters.hide })}
                className={cn(outlineLink, "mt-2")}
              >
                {t("empty.clear")}
              </Link>
            ) : (
              <Link
                href={easyHref(filters, { dialog: { type: "add" } })}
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
        <div className="overflow-x-auto xl:overflow-visible">
          <JournalsEasyTable rows={list.rows} filters={filters} />
        </div>
      )}
      <Pager
        page={list.page}
        lastPage={list.lastPage}
        shown={t("shown", { count: list.rows.length, total: list.total })}
        hrefOf={(page) => easyHref({ ...filters, page })}
      />
    </section>
  );
}

function JournalsEasyTable({ rows, filters }: { rows: JournalEasyRow[]; filters: EasyFilters }) {
  const t = useTranslations(NS);
  const money = useMoney();
  const show = (column: EasyColumn) => !filters.hide.includes(column);
  const shown = EASY_COLUMNS.filter(show);
  return (
    <table className="w-full min-w-[52rem] border-collapse">
      <thead className="bg-muted/40">
        <tr>
          {shown.map((column) => (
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
            {shown.map((column) => (
              <td
                key={column}
                data-cell={column}
                className={cn(
                  bodyCell,
                  column === "number" && "font-bold text-primary",
                  column === "type" && "font-bold",
                )}
              >
                <span dir={column === "number" ? "ltr" : undefined}>
                  {cellText(row, column, t, money)}
                </span>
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

function RowMenu({ row, filters }: { row: JournalEasyRow; filters: EasyFilters }) {
  const t = useTranslations(NS);
  const name = row.number ?? "";
  return (
    <Dropdown
      testId={`actions-${row.id}`}
      summaryLabel={t("actionsOf", { name })}
      summaryClassName="size-9 justify-center rounded-md text-muted-foreground hover:bg-accent"
      panelClassName="end-0 mt-1"
      summary={<KebabIcon className="size-5" />}
    >
      <ul className="flex flex-col">
        <li>
          <Link
            href={easyHref(filters, { dialog: { type: "edit", id: row.id } })}
            scroll={false}
            className={menuItem}
            data-action="edit"
          >
            <PencilIcon className="size-4 text-info" />
            {t("edit")}
          </Link>
        </li>
      </ul>
    </Dropdown>
  );
}

export function JournalsEasyError({ filters }: { filters: EasyFilters }) {
  const t = useTranslations(NS);
  return <ErrorCard title={t("error")} retryHref={easyHref(filters)} />;
}

export function JournalsEasyNotice({
  notice,
  filters,
}: {
  notice: EasyNotice;
  filters: EasyFilters;
}) {
  const t = useTranslations(NS);
  return (
    <NoticeBar
      notice={notice}
      text={t(`notice.${notice}`)}
      failed={notice === "save_failed"}
      closeHref={easyHref(filters)}
    />
  );
}
