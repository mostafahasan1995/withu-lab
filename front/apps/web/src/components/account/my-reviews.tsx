import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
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
import { StarIcon } from "@/components/business/customers/customer-icons";
import { outlineLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import {
  MY_REVIEW_COLUMNS,
  myReviewsHref,
  noMyReviewFilters,
  scoreText,
  toggledMyReviewColumns,
  type MyReviewColumn,
  type MyReviewFilters,
  type MyReviewRow,
  type MyReviewsPage,
} from "@/lib/account/reviews";
import { accountRoutes } from "@/lib/account/routes";
import { formatDateTime } from "@/lib/business/customers";
import { REVIEW_SEARCH_MAX } from "@/lib/business/reviews";

/**
 * "تقييماتي" (design user-dashboard 10): search, "الأعمدة", the table of the user's own reviews
 * (number, unit, text, date and the six scores) and the pages. View only, like the design. Built
 * from the business lists' parts (src/components/business/customers/list-parts.tsx).
 */

export function MyReviewsToolbar({ filters }: { filters: MyReviewFilters }) {
  const t = useTranslations("web.userDashboard.reviews");
  const locale = useLocale();
  const keep: Record<string, string> = {};
  if (filters.hide.length) keep.hide = filters.hide.join(",");
  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <ListSearch
        action={`/${locale}${accountRoutes.reviews}`}
        id="my-reviews-search"
        name="search"
        value={filters.search}
        label={t("search")}
        maxLength={REVIEW_SEARCH_MAX}
        keep={keep}
      />
      <ColumnsMenu
        columns={MY_REVIEW_COLUMNS.map((column) => ({
          key: column,
          label: t(`columns.${column}`),
          shown: !filters.hide.includes(column),
          href: myReviewsHref({ ...filters, hide: toggledMyReviewColumns(filters.hide, column) }),
        }))}
      />
    </section>
  );
}

function MyReviewsTable({ list, filters }: { list: MyReviewsPage; filters: MyReviewFilters }) {
  const t = useTranslations("web.userDashboard.reviews");
  const locale = useLocale();
  const score = (value: number | null) => <span dir="ltr">{scoreText(value)}</span>;
  const cells: Record<MyReviewColumn, (row: MyReviewRow) => React.ReactNode> = {
    unit: (row) => <span className="font-bold text-foreground">{row.unitName ?? "-"}</span>,
    text: (row) => (
      <span className="line-clamp-2 font-bold whitespace-normal text-foreground">
        {row.text ?? "-"}
      </span>
    ),
    date: (row) => formatDateTime(row.createdAt, locale),
    rating: (row) => score(row.scores.rating),
    cleanliness: (row) => score(row.scores.cleanliness),
    accuracy: (row) => score(row.scores.accuracy),
    checkIn: (row) => score(row.scores.checkIn),
    communication: (row) => score(row.scores.communication),
    value: (row) => score(row.value),
  };
  const columns = MY_REVIEW_COLUMNS.filter((column) => !filters.hide.includes(column));
  return (
    <table className="w-full min-w-[60rem] border-collapse" data-table="my-reviews">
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
                className={cn(bodyCell, column === "text" && "max-w-[18rem]")}
                data-col={column}
              >
                {cells[column](row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function MyReviewsCard({
  list,
  filters,
}: {
  list: MyReviewsPage;
  filters: MyReviewFilters;
}) {
  const t = useTranslations("web.userDashboard.reviews");
  return (
    <ListCard
      id="my-reviews"
      title={t("title")}
      count={t("count", { count: list.total })}
      footer={
        <Pager
          page={list.page}
          lastPage={list.lastPage}
          shown={t("shown", { count: list.rows.length, total: list.total })}
          hrefOf={(page) => myReviewsHref({ ...filters, page })}
        />
      }
    >
      {list.rows.length === 0 ? (
        <ListEmpty
          icon={<StarIcon className="size-6" />}
          title={filters.search ? t("empty.filteredTitle") : t("empty.title")}
          body={filters.search ? t("empty.filteredBody") : t("empty.body")}
          action={
            filters.search ? (
              <Link
                href={myReviewsHref({ ...noMyReviewFilters, hide: filters.hide })}
                className={cn(outlineLink, "mt-2")}
              >
                {t("empty.clear")}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <MyReviewsTable list={list} filters={filters} />
        </div>
      )}
    </ListCard>
  );
}

export function MyReviewsError({ filters }: { filters: MyReviewFilters }) {
  const t = useTranslations("web.userDashboard.reviews");
  return <ListError title={t("error")} retryHref={myReviewsHref(filters)} />;
}
