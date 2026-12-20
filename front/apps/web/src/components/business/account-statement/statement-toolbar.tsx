import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { SubmitOnChange } from "@/components/business/bookings/submit-on-change";
import { ExportMenu } from "@/components/business/hr-records/export-menu";
import { SearchIcon } from "@/components/business/icons";
import {
  STATEMENT_COLUMNS,
  STATEMENT_PATH,
  statementCellText,
  statementTotalsCells,
  type StatementFilters,
  type StatementRow,
  type StatementSums,
} from "@/lib/business/account-statement";

const NS = "web.business.accountStatement";

const control =
  "h-11 rounded-lg border border-border bg-card text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Export buttons (copy / Excel / print) and the filters (search by phone or booking number, from
 * and to date). A plain GET form: the report is rendered on the server from the URL. The date
 * inputs submit the form as soon as they change; search submits on Enter.
 */
export function StatementToolbar({
  filters,
  rows,
  sums,
}: {
  filters: StatementFilters;
  rows: StatementRow[];
  sums: StatementSums;
}) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const currency = useTranslations("web.business")("currency");
  const head = STATEMENT_COLUMNS.map((column) => t(`columns.${column}`));
  const body = [
    ...rows.map((row) =>
      STATEMENT_COLUMNS.map((column) => statementCellText(row, column, currency)),
    ),
    statementTotalsCells(sums, currency, t("totals")),
  ];

  return (
    <section
      aria-label={t("filtersLabel")}
      className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
    >
      <Form
        role="search"
        action={`/${locale}${STATEMENT_PATH}`}
        aria-label={t("filtersLabel")}
        className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center"
      >
        <label className="relative w-full sm:w-80">
          <span className="sr-only">{t("searchPlaceholder")}</span>
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            name="search"
            maxLength={100}
            defaultValue={filters.search ?? ""}
            placeholder={t("searchPlaceholder")}
            className={`${control} w-full ps-10 pe-3 placeholder:text-muted-foreground`}
          />
        </label>
        <label className="flex items-center gap-2">
          <span className="sr-only">{t("fromDate")}</span>
          <input
            type="date"
            name="from"
            defaultValue={filters.from ?? ""}
            aria-label={t("fromDate")}
            data-date="from"
            className={`${control} px-3`}
          />
        </label>
        <label className="flex items-center gap-2">
          <span className="sr-only">{t("toDate")}</span>
          <input
            type="date"
            name="to"
            defaultValue={filters.to ?? ""}
            aria-label={t("toDate")}
            data-date="to"
            className={`${control} px-3`}
          />
        </label>
        <SubmitOnChange selector="input[data-date='from']" />
        <SubmitOnChange selector="input[data-date='to']" />
        <button type="submit" className="sr-only">
          {t("apply")}
        </button>
      </Form>
      <ExportMenu
        head={head}
        body={body}
        fileName="account-statement"
        labels={{
          menu: t("export.menu"),
          print: t("export.print"),
          excel: t("export.excel"),
          copy: t("export.copy"),
          copied: t("export.copied"),
        }}
      />
    </section>
  );
}
