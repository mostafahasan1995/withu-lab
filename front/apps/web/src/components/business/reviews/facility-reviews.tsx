import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { CustomersIcon, EyeIcon, StarIcon } from "@/components/business/customers/customer-icons";
import {
  bodyCell,
  ColumnsMenu,
  headCell,
  ListCard,
  ListEmpty,
  ListError,
  ListSearch,
  NumberCell,
  Pager,
} from "@/components/business/customers/list-parts";
import { CloseIcon } from "@/components/business/icons";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { Link } from "@/i18n/navigation";
import { formatDateTime } from "@/lib/business/customers";
import {
  FACILITY_COLUMNS,
  facilityListHref,
  facilityReviewsHref,
  noFacilityFilters,
  REVIEW_SEARCH_MAX,
  toggledFacilityColumns,
  type FacilityColumn,
  type FacilityFilters,
  type FacilityRow,
} from "@/lib/business/reviews";
import { Stars } from "./reviews-list";

/**
 * Facility reviews ("تقييم المنشأة"): the average card, search, the columns menu, the table
 * (with a stars column) and the pages; the eye opens the rating + comment dialog (design 02).
 * View only — guests write these in the app. No unit column: a facility review is not per-unit.
 */

/** One number formatted with up to one decimal (e.g. 4.6), in Latin digits. */
const oneDecimal = (value: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(
    value,
  );

export function FacilitySummary({ average, count }: { average: number; count: number }) {
  const t = useTranslations("web.business.reviews.facility.summary");
  return (
    <section
      data-facility-summary
      aria-label={t("label")}
      className="overflow-hidden rounded-xl border border-border bg-gradient-to-l from-accent/60 to-card p-6 shadow-sm"
    >
      <div className="flex flex-col-reverse items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-2">
          <h2 className="text-base font-bold text-foreground">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
          <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
            <StarIcon className="size-4 text-highlight" />
            {t("count", { count })}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <p className="flex items-baseline gap-1" dir="ltr">
            <span className="text-4xl font-extrabold text-primary" data-facility-average>
              {oneDecimal(average)}
            </span>
            <span className="text-lg font-medium text-muted-foreground">/5</span>
          </p>
          <Stars score={average} label={t("stars", { score: oneDecimal(average) })} />
        </div>
      </div>
    </section>
  );
}

export function FacilityToolbar({ filters }: { filters: FacilityFilters }) {
  const t = useTranslations("web.business.reviews.facility");
  const locale = useLocale();
  const keep: Record<string, string> = {};
  if (filters.hide.length) keep.hide = filters.hide.join(",");
  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <ListSearch
        action={`/${locale}${facilityReviewsHref}`}
        id="facility-reviews-search"
        name="search"
        value={filters.search}
        label={t("search")}
        maxLength={REVIEW_SEARCH_MAX}
        keep={keep}
      />
      <ColumnsMenu
        columns={FACILITY_COLUMNS.map((column) => ({
          key: column,
          label: t(`columns.${column}`),
          shown: !filters.hide.includes(column),
          href: facilityListHref({
            ...filters,
            hide: toggledFacilityColumns(filters.hide, column),
          }),
        }))}
      />
    </section>
  );
}

function FacilityTable({ rows, filters }: { rows: FacilityRow[]; filters: FacilityFilters }) {
  const t = useTranslations("web.business.reviews.facility");
  const locale = useLocale();
  const shown = (column: FacilityColumn) => !filters.hide.includes(column);
  const cells: Record<FacilityColumn, (row: FacilityRow) => React.ReactNode> = {
    reviewer: (row) => (
      <span className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
          <CustomersIcon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-bold text-foreground">{row.reviewer ?? "-"}</span>
          {row.reviewerSub ? (
            <span className="truncate text-xs text-muted-foreground">{row.reviewerSub}</span>
          ) : null}
        </span>
      </span>
    ),
    rating: (row) => (
      <span className="flex items-center gap-2">
        <Stars
          score={row.rating}
          label={t("dialog.stars", { score: oneDecimal(row.rating ?? 0) })}
        />
      </span>
    ),
    text: (row) => (
      <span className="line-clamp-2 font-bold whitespace-normal text-foreground">
        {row.text ?? "-"}
      </span>
    ),
    date: (row) => formatDateTime(row.createdAt, locale),
  };
  const columns = FACILITY_COLUMNS.filter(shown);
  return (
    <table className="w-full min-w-[52rem] border-collapse" data-table="facility-reviews">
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
        {rows.map((row) => (
          <tr key={row.id} className="border-t border-border" data-facility-row={row.id}>
            <td className={bodyCell}>
              <NumberCell number={row.number} />
            </td>
            {columns.map((column) => (
              <td
                key={column}
                className={cn(bodyCell, column === "text" && "max-w-[22rem]")}
                data-col={column}
              >
                {cells[column](row)}
              </td>
            ))}
            <td className={bodyCell}>
              <Link
                href={facilityListHref(filters, { view: row.id })}
                scroll={false}
                aria-label={t("view", { number: row.number ?? "" })}
                data-view-facility={row.id}
                className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <EyeIcon className="size-5" />
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function FacilityReviewsCard({
  rows,
  total,
  filters,
  page,
  lastPage,
}: {
  rows: FacilityRow[];
  total: number;
  filters: FacilityFilters;
  page: number;
  lastPage: number;
}) {
  const t = useTranslations("web.business.reviews.facility");
  const tc = useTranslations("web.business.pricing.common.filters");
  const filtered = Boolean(filters.search);
  return (
    <ListCard
      id="facility-reviews"
      title={t("title")}
      count={t("count", { count: total })}
      footer={
        <Pager
          page={page}
          lastPage={lastPage}
          shown={t("shown", { count: rows.length, total })}
          hrefOf={(next) => facilityListHref({ ...filters, page: next })}
        />
      }
    >
      {rows.length === 0 ? (
        <ListEmpty
          icon={<StarIcon className="size-6" />}
          title={filtered ? t("empty.filteredTitle") : t("empty.title")}
          body={filtered ? t("empty.filteredBody") : t("empty.body")}
          action={
            filtered ? (
              <Link
                href={facilityListHref({ ...noFacilityFilters, hide: filters.hide })}
                className="mt-2 inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-accent"
              >
                {tc("clear")}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-x-auto xl:overflow-visible">
          <FacilityTable rows={rows} filters={filters} />
        </div>
      )}
    </ListCard>
  );
}

export function FacilityReviewsError({ filters }: { filters: FacilityFilters }) {
  const t = useTranslations("web.business.reviews.facility");
  return <ListError title={t("error")} retryHref={facilityListHref(filters)} />;
}

const CLOSE_ID = "facility-review-dialog-close";

/** One facility review (design 02): the overall rating as stars, then the comment. */
export function FacilityReviewDialog({
  row,
  filters,
}: {
  row: FacilityRow;
  filters: FacilityFilters;
}) {
  const t = useTranslations("web.business.reviews.facility.dialog");
  const tc = useTranslations("web.business.pricing.common.dialog");
  const closeHref = facilityListHref(filters);
  const value = oneDecimal(row.rating ?? 0);
  return (
    <PromoOverlay closeHref={closeHref} focusId={CLOSE_ID} dialog="facility-review">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="facility-review-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[36rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="facility-review-dialog-title" className="text-base font-bold text-foreground">
            {t("title", { name: row.reviewer ?? "-" })}
          </h2>
          <Link
            id={CLOSE_ID}
            href={closeHref}
            scroll={false}
            aria-label={tc("close")}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CloseIcon className="size-4" />
          </Link>
        </header>
        <div className="flex flex-col gap-3 p-5">
          <div
            data-score="rating"
            className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3"
          >
            <span className="text-sm font-medium text-foreground">{t("rating")}</span>
            <span className="flex items-center gap-2">
              <span className="text-xs font-bold text-muted-foreground" dir="ltr">
                {value}
              </span>
              <Stars score={row.rating} label={t("stars", { score: value })} />
            </span>
          </div>
          <p
            data-facility-comment
            className="rounded-lg bg-accent/50 px-4 py-3 text-sm text-foreground"
          >
            {row.text ?? "-"}
          </p>
        </div>
      </div>
    </PromoOverlay>
  );
}
