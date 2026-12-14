import { cn } from "@withu/ui";
import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { DrawerKeys } from "@/components/business/bookings/drawer-keys";
import {
  CheckIcon,
  ChevronDownIcon,
  ColumnsIcon,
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
import { outlineLink, primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/business/format";
import { deletePromoAction } from "@/lib/business/promos-actions";
import {
  hasPromoSearch,
  noPromoFilters,
  PROMO_COLUMNS,
  PROMO_SORTS,
  promoBase,
  promoHref,
  toggledPromoColumns,
  type DiscountType,
  type PromoColumn,
  type PromoFilters,
  type PromoKind,
  type PromoNotice,
  type PromoPage,
  type PromoStatus,
} from "@/lib/business/promos";
import { pageWindow } from "@/lib/business/query";
import { bulkFormId } from "./bulk";
import { CouponIcon, DealIcon } from "./pricing-icons";

/**
 * Parts shared by the coupons, offers and deals lists (design: business-coupons / -offers /
 * -deals): the toolbar, the card with its status tabs and pages, the row menu, the switch, the
 * empty / error states, the notice and the delete dialog. Server components: every choice is a
 * link or a form, so they work without JavaScript.
 */

const menuItem =
  "flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const toolButton =
  "h-11 gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium whitespace-nowrap text-foreground hover:bg-accent";

export const headCell =
  "whitespace-nowrap px-4 py-3.5 text-start text-xs font-medium text-muted-foreground";
export const bodyCell = "whitespace-nowrap px-4 py-4 text-sm text-muted-foreground";

/** `#12`, or "-" without a number. */
export function NumberCell({ number }: { number: string | null }) {
  return (
    <span dir="ltr" className="font-bold text-primary">
      {number ? `#${number}` : "-"}
    </span>
  );
}

/** `10 SAR` for a fixed amount, `10 %` for a percent. */
export function ValueText({ value, type }: { value: number | null; type: DiscountType }) {
  const t = useTranslations("web.business");
  if (value === null) return <span>-</span>;
  const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
  return (
    <span dir="ltr" className="font-bold text-foreground">
      {`${amount} ${type === "percent" ? "%" : t("currencyShort")}`}
    </span>
  );
}

export const DayText = ({ day }: { day: string | null }) => <span dir="ltr">{formatDay(day)}</span>;

/**
 * Search, sort, columns, the bulk delete (shown once a row is ticked) and the add button.
 * Each list passes what it has: deals have no add button and no bulk delete (design 00).
 */
export function PromoToolbar({
  kind,
  filters,
  addLabel,
  bulk,
}: {
  kind: PromoKind;
  filters: PromoFilters;
  /** "Add coupon" / "Add offer"; none for deals. */
  addLabel?: string;
  /** Rows can be ticked and deleted together. */
  bulk: boolean;
}) {
  const t = useTranslations("web.business.pricing");
  const locale = useLocale();
  const action = `/${locale}${promoBase(kind)}`;
  const show = (column: PromoColumn) => !filters.hide.includes(column);
  const keep = (
    <>
      {filters.status ? <input type="hidden" name="status" value={filters.status} /> : null}
      {filters.sort !== "newest" ? <input type="hidden" name="sort" value={filters.sort} /> : null}
      {filters.hide.length ? (
        <input type="hidden" name="hide" value={filters.hide.join(",")} />
      ) : null}
    </>
  );

  return (
    <section
      aria-label={t(`${kind}.filtersLabel`)}
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Form action={action} role="search" className="relative w-full sm:w-80">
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
            placeholder={t(`${kind}.search`)}
            className="h-11 w-full rounded-lg border border-border bg-card ps-10 pe-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </Form>

        <Dropdown
          testId="sort"
          summaryLabel={t("common.sort.label")}
          summaryClassName={toolButton}
          panelClassName="start-0"
          summary={
            <>
              {t(`common.sort.${filters.sort}`)}
              <ChevronDownIcon className="size-4 text-muted-foreground" />
            </>
          }
        >
          <ul className="flex flex-col">
            {PROMO_SORTS.map((sort) => (
              <li key={sort}>
                <Link
                  href={promoHref(kind, { ...filters, sort, page: 1 })}
                  aria-current={filters.sort === sort ? "true" : undefined}
                  data-sort={sort}
                  className={menuItem}
                >
                  <span className="flex-1">{t(`common.sort.${sort}`)}</span>
                  {filters.sort === sort ? <CheckIcon className="size-4 text-primary" /> : null}
                </Link>
              </li>
            ))}
          </ul>
        </Dropdown>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {bulk ? (
          // Opens the delete dialog for the ticked rows (`?delete=a&delete=b`).
          <Form action={action} id={bulkFormId(kind)} className="contents">
            {keep}
            {filters.search ? <input type="hidden" name="search" value={filters.search} /> : null}
            {filters.page > 1 ? (
              <input type="hidden" name="page" value={String(filters.page)} />
            ) : null}
            <button
              type="submit"
              data-bulk-delete="true"
              className="hidden h-11 items-center gap-2 rounded-lg border border-border bg-card px-5 text-sm font-medium text-destructive group-has-[[data-bulk]:checked]/promos:inline-flex hover:bg-destructive/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <TrashIcon className="size-4" />
              {t("common.actions.delete")}
            </button>
          </Form>
        ) : null}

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
            {PROMO_COLUMNS[kind].map((column) => (
              <li key={column}>
                <Link
                  href={promoHref(kind, {
                    ...filters,
                    hide: toggledPromoColumns(kind, filters.hide, column),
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

        {addLabel ? (
          <Link
            href={promoHref(kind, filters, { dialog: { type: "add" } })}
            scroll={false}
            data-add={kind}
            className={cn(primaryLink, "h-11 px-5")}
          >
            <PlusIcon className="size-4" />
            {addLabel}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

const pageButton =
  "inline-flex size-8 items-center justify-center rounded-md border text-sm font-medium";

/** "Showing 4 of 4 coupons" and the page links (always shown, like the design). */
function PromoFooter({
  kind,
  list,
  filters,
}: {
  kind: PromoKind;
  list: PromoPage<unknown>;
  filters: PromoFilters;
}) {
  const t = useTranslations("web.business.pricing");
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
        href={promoHref(kind, { ...filters, page })}
        aria-label={label}
        className={cn(pageButton, "border-border text-foreground hover:bg-accent")}
      >
        {icon}
      </Link>
    );
  };

  return (
    <div className="flex flex-col items-center gap-3 border-t border-border px-5 py-4 sm:flex-row sm:justify-between lg:px-6">
      <p className="text-xs text-muted-foreground" data-promos-shown>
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
                  href={promoHref(kind, { ...filters, page })}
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

const tabsOf: (PromoStatus | null)[] = [null, "active", "inactive"];

/** The list card: title and count, status tabs, the table (or an empty note) and the pages. */
export function PromoCard({
  kind,
  list,
  filters,
  addLabel,
  children,
}: {
  kind: PromoKind;
  list: PromoPage<unknown>;
  filters: PromoFilters;
  addLabel?: string;
  /** The table (only drawn when there are rows). */
  children: ReactNode;
}) {
  const t = useTranslations("web.business.pricing");
  return (
    <section
      aria-labelledby={`${kind}-card-title`}
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id={`${kind}-card-title`} className="text-base font-bold text-foreground">
          {t(`${kind}.title`)}
        </h2>
        <span className="text-xs text-muted-foreground" data-promos-total>
          {t(`${kind}.count`, { count: list.total })}
        </span>
      </header>

      <nav aria-label={t("common.filters.status")} className="overflow-x-auto px-5 lg:px-6">
        {/* tab-bar: the underline slides to the new status (packages/theme/interaction.css). */}
        <ul className="tab-bar tab-bar-line flex w-max gap-6">
          {tabsOf.map((status) => {
            const active = filters.status === status;
            return (
              <li key={status ?? "all"}>
                <Link
                  href={promoHref(kind, { ...filters, status, page: 1 })}
                  aria-current={active ? "page" : undefined}
                  data-status-tab={status ?? "all"}
                  className={cn(
                    "inline-flex h-12 items-center text-sm whitespace-nowrap",
                    active
                      ? "font-bold text-primary"
                      : "font-medium text-muted-foreground hover:text-foreground",
                  )}
                >
                  {status ? t(`${kind}.status.${status}`) : t("common.filters.all")}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Re-mounted per status, so the new rows fade in. */}
      <div key={filters.status ?? "all"} className="tab-panel" data-tab-panel>
        {list.rows.length === 0 ? (
          <PromoEmpty kind={kind} filters={filters} addLabel={addLabel} />
        ) : (
          // Scrolls sideways on phones and tablets; from xl up it fits and the menus may overflow.
          <div className="overflow-x-auto xl:overflow-visible">{children}</div>
        )}
      </div>

      <PromoFooter kind={kind} list={list} filters={filters} />
    </section>
  );
}

/** Kebab menu of a row: edit, or open the delete dialog. Items without an href are left out. */
export function RowMenu({
  label,
  editHref,
  deleteHref,
  testId,
}: {
  label: string;
  editHref: string | null;
  deleteHref: string | null;
  testId: string;
}) {
  const t = useTranslations("web.business.pricing.common.actions");
  if (!editHref && !deleteHref) return null;
  return (
    <Dropdown
      testId={testId}
      summaryLabel={label}
      summaryClassName="size-9 justify-center rounded-md text-muted-foreground hover:bg-accent"
      panelClassName="end-0 mt-1"
      summary={<KebabIcon className="size-5" />}
    >
      <ul className="flex flex-col">
        {editHref ? (
          <li>
            <Link href={editHref} scroll={false} className={menuItem} data-action="edit">
              <PencilIcon className="size-4 text-info" />
              {t("edit")}
            </Link>
          </li>
        ) : null}
        {deleteHref ? (
          <li>
            <Link
              href={deleteHref}
              scroll={false}
              className={cn(menuItem, "text-destructive")}
              data-action="delete"
            >
              <TrashIcon className="size-4" />
              {t("delete")}
            </Link>
          </li>
        ) : null}
      </ul>
    </Dropdown>
  );
}

/** A row checkbox for the bulk delete (part of the toolbar's form). */
export function RowCheck({ kind, id, label }: { kind: PromoKind; id: string; label: string }) {
  return (
    <input
      type="checkbox"
      name="delete"
      value={id}
      form={bulkFormId(kind)}
      data-bulk="true"
      aria-label={label}
      className="size-4 cursor-pointer rounded border-border accent-primary"
    />
  );
}

/** No row to list: a first-time note (with the add button), or a hint to change the search. */
export function PromoEmpty({
  kind,
  filters,
  addLabel,
}: {
  kind: PromoKind;
  filters: PromoFilters;
  addLabel?: string;
}) {
  const t = useTranslations("web.business.pricing");
  const filtered = hasPromoSearch(filters);
  const Icon = kind === "deals" ? DealIcon : CouponIcon;
  return (
    <div data-state="empty" className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="flex size-12 items-center justify-center rounded-lg bg-accent text-primary">
        <Icon className="size-6" />
      </span>
      <p className="font-bold text-foreground">
        {filtered ? t(`${kind}.empty.filteredTitle`) : t(`${kind}.empty.title`)}
      </p>
      <p className="max-w-md text-sm text-muted-foreground">
        {filtered ? t(`${kind}.empty.filteredBody`) : t(`${kind}.empty.body`)}
      </p>
      {filtered ? (
        <Link
          href={promoHref(kind, { ...noPromoFilters, sort: filters.sort, hide: filters.hide })}
          className={cn(outlineLink, "mt-2")}
        >
          {t("common.filters.clear")}
        </Link>
      ) : addLabel ? (
        <Link
          href={promoHref(kind, filters, { dialog: { type: "add" } })}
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
export function PromoError({ kind, filters }: { kind: PromoKind; filters: PromoFilters }) {
  const t = useTranslations("web.business.pricing");
  return (
    <section
      role="alert"
      data-state="error"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-16 text-center"
    >
      <p className="font-bold text-destructive">{t(`${kind}.error`)}</p>
      <p className="text-sm text-muted-foreground">{t("common.error.body")}</p>
      <Link href={promoHref(kind, filters)} className={cn(primaryLink, "mt-2")}>
        {t("common.error.retry")}
      </Link>
    </section>
  );
}

/** Note after a write (`?notice=`). */
export function PromoNoticeBanner({ kind, notice }: { kind: PromoKind; notice: PromoNotice }) {
  const t = useTranslations("web.business.pricing");
  const failed = notice.endsWith("_failed") || notice === "conflict";
  return (
    <p
      role={failed ? "alert" : "status"}
      data-notice={notice}
      className={cn(
        "rounded-xl px-4 py-3 text-sm font-medium",
        failed ? tones.danger : tones.success,
      )}
    >
      {t(`${kind}.notice.${notice}`)}
    </p>
  );
}

/** Title and breadcrumb of a pricing page ("Pricing • Coupons"). */
export function PromoPageHeader({ kind }: { kind: PromoKind }) {
  const t = useTranslations("web.business");
  return (
    <header className="flex flex-col gap-2">
      <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t(`nav.${kind}`)}</h1>
      <nav aria-label={t("pricing.common.breadcrumb")}>
        <ol className="flex items-center gap-2 text-sm text-muted-foreground">
          <li>{t("nav.pricing")}</li>
          <li aria-hidden="true" className="size-1 rounded-full bg-muted-foreground" />
          <li aria-current="page">{t(`nav.${kind}`)}</li>
        </ol>
      </nav>
    </header>
  );
}

const DELETE_CANCEL_ID = "promo-delete-cancel";

/** A dialog over the list: backdrop and ✕ are links back to the list; Escape closes it too. */
export function PromoOverlay({
  closeHref,
  focusId,
  children,
  dialog,
}: {
  closeHref: string;
  focusId: string;
  children: ReactNode;
  dialog: string;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" data-dialog={dialog}>
      <Link
        href={closeHref}
        scroll={false}
        tabIndex={-1}
        aria-hidden="true"
        className="absolute inset-0 bg-scrim/40 backdrop-blur-sm"
      />
      {children}
      <DrawerKeys closeHref={closeHref} focusId={focusId} />
    </div>
  );
}

/**
 * "Delete this coupon?" (or the ticked ones) over the list, when the URL has `?delete=`. The
 * confirm button posts to the delete action.
 */
export function PromoDeleteDialog({
  kind,
  ids,
  filters,
}: {
  kind: PromoKind;
  ids: string[];
  filters: PromoFilters;
}) {
  const t = useTranslations("web.business.pricing");
  const locale = useLocale();
  const closeHref = promoHref(kind, filters);
  const many = ids.length > 1;
  return (
    <PromoOverlay closeHref={closeHref} focusId={DELETE_CANCEL_ID} dialog="delete">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="promo-delete-title"
        aria-describedby="promo-delete-body"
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
        <h2 id="promo-delete-title" className="text-lg font-bold text-foreground">
          {many ? t(`${kind}.delete.manyTitle`, { count: ids.length }) : t(`${kind}.delete.title`)}
        </h2>
        <p id="promo-delete-body" className="text-sm text-muted-foreground">
          {many ? t(`${kind}.delete.manyBody`) : t(`${kind}.delete.body`)}
        </p>
        <form action={deletePromoAction} className="mt-2 flex w-full flex-col gap-2 sm:flex-row">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="ids" value={ids.join(",")} />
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
