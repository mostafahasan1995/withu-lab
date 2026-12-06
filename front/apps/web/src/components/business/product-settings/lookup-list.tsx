import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { KebabIcon, TrashIcon } from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import { ImageIcon, PencilIcon, PlusIcon } from "@/components/business/icons";
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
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
import { Link } from "@/i18n/navigation";
import {
  LOOKUP_COLUMNS,
  lookupCellText,
  lookupHref,
  lookupPath,
  noLookupFilters,
  toggledLookupColumns,
  type LookupColumn,
  type LookupFilters,
  type LookupKind,
  type LookupNotice,
  type LookupPage,
  type LookupRow,
} from "@/lib/business/product-settings";
import { BrandsIcon, CategoriesIcon, UnitsIcon } from "./product-settings-icons";

/**
 * A list of the product settings (designs business-product-settings 00-02): search, columns,
 * add, the table with a ⋮ menu per row (edit, delete) and the pages; the dialogs (03-11) are
 * opened by the URL. Server components: every choice is a link or a form.
 */

const NS = "web.business.productSettings";
const EMPTY_ICONS = { units: UnitsIcon, categories: CategoriesIcon, brands: BrandsIcon };

export function LookupToolbar({ kind, filters }: { kind: LookupKind; filters: LookupFilters }) {
  const t = useTranslations(NS);
  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      {/* Keyed by the search: its input is uncontrolled, so "مسح البحث" must empty it too. */}
      <SearchBox
        key={filters.search ?? ""}
        id={`${kind}-search`}
        action={lookupPath(kind)}
        value={filters.search}
        hide={filters.hide}
      />
      <div className="flex flex-wrap items-center gap-3">
        <ColumnsMenu
          columns={LOOKUP_COLUMNS[kind]}
          hidden={filters.hide}
          label={(column) => t(`columns.${column}`)}
          hrefOf={(column) =>
            lookupHref(kind, {
              ...filters,
              hide: toggledLookupColumns(kind, filters.hide, column),
            })
          }
        />
        <Link
          href={lookupHref(kind, filters, { dialog: { type: "add" } })}
          scroll={false}
          data-add={kind}
          className={cn(primaryLink, "h-11 px-5")}
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      </div>
    </section>
  );
}

export function LookupCard({
  kind,
  list,
  filters,
}: {
  kind: LookupKind;
  list: LookupPage;
  filters: LookupFilters;
}) {
  const t = useTranslations(`${NS}.kinds.${kind}`);
  const tc = useTranslations(NS);
  const filtered = Boolean(filters.search);
  const EmptyIcon = EMPTY_ICONS[kind];
  return (
    <section
      aria-labelledby={`${kind}-card-title`}
      data-list={kind}
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id={`${kind}-card-title`} className="text-base font-bold text-foreground">
          {t("title")}
        </h2>
        <span className="text-xs text-muted-foreground" data-list-total>
          {t("count", { count: list.total })}
        </span>
      </header>
      {list.rows.length === 0 ? (
        <EmptyState
          icon={<EmptyIcon className="size-6" />}
          title={filtered ? tc("empty.filteredTitle") : t("empty.title")}
          body={filtered ? tc("empty.filteredBody") : t("empty.body")}
          action={
            filtered ? (
              <Link
                href={lookupHref(kind, { ...noLookupFilters, hide: filters.hide })}
                className={cn(outlineLink, "mt-2")}
              >
                {tc("empty.clear")}
              </Link>
            ) : (
              <Link
                href={lookupHref(kind, filters, { dialog: { type: "add" } })}
                scroll={false}
                className={cn(primaryLink, "mt-2")}
              >
                <PlusIcon className="size-4" />
                {tc("add")}
              </Link>
            )
          }
        />
      ) : (
        // Scrolls sideways on phones; from md up it fits and the menus may overflow.
        <div className="overflow-x-auto md:overflow-visible">
          <LookupTable kind={kind} rows={list.rows} filters={filters} />
        </div>
      )}
      <Pager
        page={list.page}
        lastPage={list.lastPage}
        shown={t("shown", { count: list.rows.length, total: list.total })}
        hrefOf={(page) => lookupHref(kind, { ...filters, page })}
      />
    </section>
  );
}

function BrandImage({ row }: { row: LookupRow }) {
  const t = useTranslations(NS);
  return row.image ? (
    // eslint-disable-next-line @next/next/no-img-element -- a same-origin /media image; next/image would add style=""
    <img
      src={row.image}
      alt={t("imageOf", { name: row.name })}
      loading="lazy"
      data-brand-image="true"
      className="size-9 rounded-full border border-border object-cover"
    />
  ) : (
    <span
      role="img"
      aria-label={t("noImage")}
      data-brand-image="none"
      className="flex size-9 items-center justify-center rounded-full border border-border bg-muted text-muted-foreground"
    >
      <ImageIcon className="size-4" />
    </span>
  );
}

function LookupTable({
  kind,
  rows,
  filters,
}: {
  kind: LookupKind;
  rows: LookupRow[];
  filters: LookupFilters;
}) {
  const t = useTranslations(NS);
  const columns = LOOKUP_COLUMNS[kind].filter((column) => !filters.hide.includes(column));
  const cell = (row: LookupRow, column: LookupColumn) => {
    if (column === "image") return <BrandImage row={row} />;
    const text = lookupCellText(row, column);
    if (column === "number") return <span dir="ltr">{text}</span>;
    if (column === "description") {
      return (
        <span className="block max-w-[22rem] truncate" title={row.description || undefined}>
          {text}
        </span>
      );
    }
    return <span dir={column === "symbol" ? "auto" : undefined}>{text}</span>;
  };
  return (
    <table className="w-full min-w-[40rem] border-collapse" data-table={kind}>
      <thead className="bg-muted/50">
        <tr>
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
        {rows.map((row) => (
          <tr key={row.id} data-row={row.id} className="border-t border-border">
            {columns.map((column) => (
              <td
                key={column}
                data-cell={column}
                className={cn(
                  bodyCell,
                  column === "image" && "py-2.5",
                  column === "number" ? "font-bold text-primary" : "font-bold",
                )}
              >
                {cell(row, column)}
              </td>
            ))}
            <td className={bodyCell}>
              <RowMenu kind={kind} row={row} filters={filters} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RowMenu({
  kind,
  row,
  filters,
}: {
  kind: LookupKind;
  row: LookupRow;
  filters: LookupFilters;
}) {
  const t = useTranslations(NS);
  return (
    <Dropdown
      testId={`actions-${row.id}`}
      summaryLabel={t("actionsOf", { name: row.name })}
      summaryClassName="size-9 justify-center rounded-md text-muted-foreground hover:bg-accent"
      panelClassName="end-0 mt-1"
      summary={<KebabIcon className="size-5" />}
    >
      <ul className="flex flex-col">
        <li>
          <Link
            href={lookupHref(kind, filters, { dialog: { type: "edit", id: row.id } })}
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
            href={lookupHref(kind, filters, { dialog: { type: "delete", id: row.id } })}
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

export function LookupError({ kind, filters }: { kind: LookupKind; filters: LookupFilters }) {
  const t = useTranslations(`${NS}.kinds.${kind}`);
  return <ErrorCard title={t("error")} retryHref={lookupHref(kind, filters)} />;
}

export function LookupNoticeBar({
  kind,
  notice,
  filters,
}: {
  kind: LookupKind;
  notice: LookupNotice;
  filters: LookupFilters;
}) {
  const t = useTranslations(`${NS}.kinds.${kind}.notice`);
  return (
    <NoticeBar
      notice={notice}
      text={t(notice)}
      failed={false}
      closeHref={lookupHref(kind, filters)}
    />
  );
}
