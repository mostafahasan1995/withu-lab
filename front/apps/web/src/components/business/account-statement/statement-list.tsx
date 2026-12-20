import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import {
  bodyCell,
  EmptyState,
  ErrorCard,
  headCell,
} from "@/components/business/purchases/list-parts";
import { ChartIcon } from "@/components/business/shell/nav-icons";
import {
  hasStatementFilters,
  ownerCommissionText,
  statementCellText,
  statementHref,
  STATEMENT_COLUMNS,
  type StatementColumn,
  type StatementFilters,
  type StatementRow,
  type StatementSums,
} from "@/lib/business/account-statement";
import { moneyText } from "@/lib/business/hr-cells";

const NS = "web.business.accountStatement";

/** The report card: a header, the table and the totals row; or the empty state (design A15). */
export function StatementCard({
  rows,
  sums,
  filters,
}: {
  rows: StatementRow[];
  sums: StatementSums;
  filters: StatementFilters;
}) {
  const t = useTranslations(NS);
  const filtered = hasStatementFilters(filters);
  return (
    <section
      aria-labelledby="statement-card-title"
      className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 lg:px-6">
        <h2 id="statement-card-title" className="text-base font-bold text-foreground">
          {t("cardTitle")}
        </h2>
        <span className="text-xs text-muted-foreground" data-statement-count>
          {t("count", { count: rows.length })}
        </span>
      </header>
      {rows.length === 0 ? (
        <EmptyState
          icon={<ChartIcon className="size-6" />}
          title={filtered ? t("empty.filteredTitle") : t("empty.title")}
          body={filtered ? t("empty.filteredBody") : t("empty.body")}
          action={null}
        />
      ) : (
        <div className="overflow-x-auto">
          <StatementTable rows={rows} sums={sums} />
        </div>
      )}
    </section>
  );
}

function StatementTable({ rows, sums }: { rows: StatementRow[]; sums: StatementSums }) {
  const t = useTranslations(NS);
  const currency = useTranslations("web.business")("currency");
  const cell = (row: StatementRow, column: StatementColumn) =>
    statementCellText(row, column, currency);
  return (
    <table className="w-full min-w-[64rem] border-collapse">
      <thead className="bg-muted/40">
        <tr>
          {STATEMENT_COLUMNS.map((column) => (
            <th key={column} scope="col" className={headCell} data-col={column}>
              {t(`columns.${column}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} data-row={row.id} className="border-t border-border">
            {STATEMENT_COLUMNS.map((column) => (
              <td
                key={column}
                data-cell={column}
                className={cn(
                  bodyCell,
                  column === "reservation" && "font-bold text-primary",
                  column === "guest" && "font-medium",
                  column === "receivedForOwner" && "font-bold text-success",
                )}
              >
                {column === "ownerCommission" ? (
                  <PercentPill percent={row.ownerCommission} />
                ) : (
                  <span dir={column === "reservation" || column === "date" ? "ltr" : undefined}>
                    {cell(row, column)}
                  </span>
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr data-row="totals" className="border-t-2 border-border bg-muted/30 font-bold">
          <td className={bodyCell} />
          <td className={cn(bodyCell, "text-foreground")}>{t("totals")}</td>
          <td className={bodyCell} data-total="total" dir="ltr">
            {moneyText(sums.totalBookings, currency)}
          </td>
          <td className={bodyCell} />
          <td className={bodyCell} data-total="commissionTax" dir="ltr">
            {moneyText(sums.commissionTax, currency)}
          </td>
          <td className={bodyCell} data-total="net" dir="ltr">
            {moneyText(sums.net, currency)}
          </td>
          <td className={cn(bodyCell, "text-success")} data-total="receivedForOwner" dir="ltr">
            {moneyText(sums.receivedForOwner, currency)}
          </td>
          <td className={bodyCell} />
        </tr>
      </tfoot>
    </table>
  );
}

/** The owner commission percent, as a small muted pill (design: a `10%` pill). */
function PercentPill({ percent }: { percent: number | null }) {
  if (percent === null) return <span className="text-muted-foreground">-</span>;
  return (
    <span
      data-percent
      className="inline-flex items-center rounded-md bg-accent px-2 py-0.5 text-xs font-bold text-primary"
    >
      {ownerCommissionText(percent)}
    </span>
  );
}

export function StatementError({ filters }: { filters: StatementFilters }) {
  const t = useTranslations(NS);
  return <ErrorCard title={t("error")} retryHref={statementHref(filters)} />;
}
