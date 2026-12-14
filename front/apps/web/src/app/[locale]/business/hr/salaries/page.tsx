import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { HrCard, HrError, HrPageHeader, HrToolbar } from "@/components/business/hr-records/hr-list";
import { SalariesTable } from "@/components/business/hr-records/hr-tables";
import { exportBody } from "@/lib/business/hr-cells";
import { HR_COLUMNS, parseHrFilters, type HrColumn } from "@/lib/business/hr-records";
import { getSalaries } from "@/lib/business/hr-records-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.hrPayroll.salaries" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * The month's salaries ("الرواتب", design hr-salaries): one line per employee with every amount
 * computed by the backend's payroll (base, allowances, delays, overtime, rewards, deductions,
 * social insurance, advances, custody and the net). Year and month (this month by default), name
 * search, columns, pages and the ⋮ export menu (all the month's lines). Guarded by the business
 * layout.
 */
export default async function BusinessSalariesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const filters = parseHrFilters("salaries", await searchParams);
  const t = await getTranslations("web.business");
  const result = await getSalaries(locale, filters);
  const columns = (HR_COLUMNS.salaries as readonly HrColumn[]).filter(
    (c) => !filters.hide.includes(c),
  );
  const exportData =
    result.state === "ok"
      ? {
          head: columns.map((c) => t(`hrPayroll.salaries.columns.${c}`)),
          body: exportBody("salaries", result.all ?? result.rows, columns, {
            currency: t("currencyShort"),
            reason: (reason) => reason,
          }),
          fileName: t("hrPayroll.salaries.fileName", {
            year: filters.year ?? "",
            month: String(filters.month ?? "").padStart(2, "0"),
          }),
        }
      : undefined;

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <HrPageHeader kind="salaries" />
      <HrToolbar kind="salaries" filters={filters} exportData={exportData} />
      {result.state === "error" ? (
        <HrError kind="salaries" filters={filters} />
      ) : (
        <HrCard kind="salaries" list={result} filters={filters}>
          <SalariesTable rows={result.rows} filters={filters} />
        </HrCard>
      )}
    </div>
  );
}
