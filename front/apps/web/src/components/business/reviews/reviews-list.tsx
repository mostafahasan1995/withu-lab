import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { CheckIcon, ChevronDownIcon } from "@/components/business/contracts/contract-icons";
import { Dropdown } from "@/components/business/contracts/dropdown";
import {
  CustomersIcon,
  EyeIcon,
  StarFilledIcon,
  StarIcon,
} from "@/components/business/customers/customer-icons";
import {
  bodyCell,
  ColumnsMenu,
  headCell,
  ListCard,
  ListEmpty,
  ListError,
  ListSearch,
  menuItem,
  NumberCell,
  Pager,
  toolButton,
} from "@/components/business/customers/list-parts";
import { CloseIcon } from "@/components/business/icons";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { outlineLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { formatDateTime } from "@/lib/business/customers";
import type { UnitOption } from "@/lib/business/promo-rows";
import {
  noReviewFilters,
  REVIEW_COLUMNS,
  REVIEW_SCORES,
  REVIEW_SEARCH_MAX,
  reviewsListHref,
  starsOf,
  toggledReviewColumns,
  unitReviewsHref,
  type ReviewColumn,
  type ReviewFilters,
  type ReviewRow,
  type ReviewsPage,
} from "@/lib/business/reviews";

/**
 * Reviews of the owner's units (design business-reviews 01): search, the unit filter, columns,
 * the table and the pages; the eye opens the scores dialog (00, `?view=`). View only.
 */

export function ReviewsToolbar({
  filters,
  units,
}: {
  filters: ReviewFilters;
  units: UnitOption[];
}) {
  const t = useTranslations("web.business.reviews.units");
  const locale = useLocale();
  const keep: Record<string, string> = {};
  if (filters.unit) keep.unit = filters.unit;
  if (filters.hide.length) keep.hide = filters.hide.join(",");
  const selected = units.find((unit) => unit.id === filters.unit);
  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <ListSearch
          action={`/${locale}${unitReviewsHref}`}
          id="reviews-search"
          name="search"
          value={filters.search}
          label={t("search")}
          maxLength={REVIEW_SEARCH_MAX}
          keep={keep}
        />
        <Dropdown
          testId="unit-filter"
          summaryLabel={t("unitFilter")}
          summaryClassName={toolButton}
          panelClassName="start-0 max-h-80 overflow-y-auto"
          summary={
            <>
              <span className="max-w-48 truncate">{selected?.title ?? t("unitFilter")}</span>
              <ChevronDownIcon className="size-4 text-muted-foreground" />
            </>
          }
        >
          <ul className="flex flex-col">
            <li>
              <Link
                href={reviewsListHref({ ...filters, unit: null, page: 1 })}
                aria-current={filters.unit === null ? "true" : undefined}
                data-unit="all"
                className={menuItem}
              >
                <span className="flex-1">{t("allUnits")}</span>
                {filters.unit === null ? <CheckIcon className="size-4 text-primary" /> : null}
              </Link>
            </li>
            {units.map((unit) => (
              <li key={unit.id}>
                <Link
                  href={reviewsListHref({ ...filters, unit: unit.id, page: 1 })}
                  aria-current={filters.unit === unit.id ? "true" : undefined}
                  data-unit={unit.id}
                  className={menuItem}
                >
                  <span className="flex-1 truncate">{unit.title}</span>
                  {filters.unit === unit.id ? <CheckIcon className="size-4 text-primary" /> : null}
                </Link>
              </li>
            ))}
          </ul>
        </Dropdown>
      </div>
      <ColumnsMenu
        columns={REVIEW_COLUMNS.map((column) => ({
          key: column,
          label: t(`columns.${column}`),
          shown: !filters.hide.includes(column),
          href: reviewsListHref({ ...filters, hide: toggledReviewColumns(filters.hide, column) }),
        }))}
      />
    </section>
  );
}

/** Five stars of a score; half stars are drawn as a clipped filled star over an empty one. */
export function Stars({ score, label }: { score: number | null; label: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" dir="ltr" role="img" aria-label={label}>
      {starsOf(score).map((star, i) => (
        <span key={i} className="relative inline-flex size-4" data-star={star}>
          <StarFilledIcon className="size-4 text-highlight/30" />
          {star === "empty" ? null : (
            <span
              className={cn(
                "absolute inset-y-0 start-0 overflow-hidden",
                star === "half" ? "w-1/2" : "w-full",
              )}
            >
              <StarFilledIcon className="size-4 text-highlight" />
            </span>
          )}
        </span>
      ))}
    </span>
  );
}

export function ReviewsTable({ list, filters }: { list: ReviewsPage; filters: ReviewFilters }) {
  const t = useTranslations("web.business.reviews.units");
  const locale = useLocale();
  const shown = (column: ReviewColumn) => !filters.hide.includes(column);
  const cells: Record<ReviewColumn, (row: ReviewRow) => React.ReactNode> = {
    guest: (row) => (
      <span className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
          <CustomersIcon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-bold text-foreground">{row.guest ?? "-"}</span>
          {row.guestCity ? (
            <span className="truncate text-xs text-muted-foreground">{row.guestCity}</span>
          ) : null}
        </span>
      </span>
    ),
    unit: (row) =>
      row.unitName ? (
        row.propertyId ? (
          <Link
            href={`/business/properties/${encodeURIComponent(row.propertyId)}`}
            className="font-bold text-foreground underline underline-offset-4 hover:text-primary"
          >
            {row.unitName}
          </Link>
        ) : (
          <span className="font-bold text-foreground underline underline-offset-4">
            {row.unitName}
          </span>
        )
      ) : (
        "-"
      ),
    text: (row) => (
      <span className="line-clamp-2 font-bold whitespace-normal text-foreground">
        {row.text ?? "-"}
      </span>
    ),
    date: (row) => formatDateTime(row.createdAt, locale),
  };
  const columns = REVIEW_COLUMNS.filter(shown);
  return (
    <table className="w-full min-w-[56rem] border-collapse" data-table="unit-reviews">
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
          <tr key={row.id} className="border-t border-border" data-review-row={row.id}>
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
                href={reviewsListHref(filters, { view: row.id })}
                scroll={false}
                aria-label={t("view", { number: row.number ?? "" })}
                data-view-review={row.id}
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

export function ReviewsCard({ list, filters }: { list: ReviewsPage; filters: ReviewFilters }) {
  const t = useTranslations("web.business.reviews.units");
  const tc = useTranslations("web.business.pricing.common.filters");
  const filtered = Boolean(filters.search || filters.unit);
  return (
    <ListCard
      id="unit-reviews"
      title={t("title")}
      count={t("count", { count: list.total })}
      footer={
        <Pager
          page={list.page}
          lastPage={list.lastPage}
          shown={t("shown", { count: list.rows.length, total: list.total })}
          hrefOf={(page) => reviewsListHref({ ...filters, page })}
        />
      }
    >
      {list.rows.length === 0 ? (
        <ListEmpty
          icon={<StarIcon className="size-6" />}
          title={filtered ? t("empty.filteredTitle") : t("empty.title")}
          body={filtered ? t("empty.filteredBody") : t("empty.body")}
          action={
            filtered ? (
              <Link
                href={reviewsListHref({ ...noReviewFilters, hide: filters.hide })}
                className={cn(outlineLink, "mt-2")}
              >
                {tc("clear")}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-x-auto xl:overflow-visible">
          <ReviewsTable list={list} filters={filters} />
        </div>
      )}
    </ListCard>
  );
}

export function ReviewsError({ filters }: { filters: ReviewFilters }) {
  const t = useTranslations("web.business.reviews.units");
  return <ListError title={t("error")} retryHref={reviewsListHref(filters)} />;
}

const CLOSE_ID = "review-dialog-close";

/** The scores of one review (design 00): overall, cleanliness, accuracy, check-in, communication. */
export function ReviewDialog({ row, filters }: { row: ReviewRow; filters: ReviewFilters }) {
  const t = useTranslations("web.business.reviews.units.dialog");
  const tc = useTranslations("web.business.pricing.common.dialog");
  const closeHref = reviewsListHref(filters);
  const value = (score: number | null) =>
    score === null
      ? "-"
      : new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(score);
  return (
    <PromoOverlay closeHref={closeHref} focusId={CLOSE_ID} dialog="review">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[36rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 id="review-dialog-title" className="text-base font-bold text-foreground">
            {t("title", { name: row.guest ?? "-" })}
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
        <ul className="flex flex-col gap-3 p-5">
          {REVIEW_SCORES.map((score) => (
            <li
              key={score}
              data-score={score}
              className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3"
            >
              <span className="text-sm font-medium text-foreground">{t(`scores.${score}`)}</span>
              <span className="flex items-center gap-2">
                <span className="text-xs font-bold text-muted-foreground" dir="ltr">
                  {value(row.scores[score])}
                </span>
                <Stars
                  score={row.scores[score]}
                  label={t("stars", { score: value(row.scores[score]) })}
                />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </PromoOverlay>
  );
}

/** "تقييم التجارب": the backend has no experience reviews yet, so the list is empty. */
export function ExperienceReviewsCard() {
  const t = useTranslations("web.business.reviews.experiences");
  return (
    <ListCard id="experience-reviews" title={t("title")} count={t("count", { count: 0 })}>
      <ListEmpty
        icon={<StarIcon className="size-6" />}
        title={t("empty.title")}
        body={t("empty.body")}
      />
    </ListCard>
  );
}
