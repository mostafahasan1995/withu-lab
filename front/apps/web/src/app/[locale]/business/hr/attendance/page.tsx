import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AttendanceDialog } from "@/components/business/hr-records/hr-dialogs";
import {
  HrCard,
  HrError,
  HrNoticeBanner,
  HrPageHeader,
  HrToolbar,
} from "@/components/business/hr-records/hr-list";
import { AttendanceTable } from "@/components/business/hr-records/hr-tables";
import { getWizardCities } from "@/lib/business/properties-data";
import { getAttendance, getEmployeeOptions } from "@/lib/business/hr-records-data";
import { parseHrDialog, parseHrFilters, parseHrNotice } from "@/lib/business/hr-records";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.hrPayroll.attendance" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * Attendance of the owner's employees (design hr-attendance): search, columns, pages and the
 * "add attendance" dialog with the entry and exit places on maps. Every choice is a URL search
 * param (src/lib/business/hr-records.ts). Guarded by the business layout.
 */
export default async function BusinessAttendancePage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseHrFilters("attendance", query);
  const notice = parseHrNotice(query);
  const dialog = parseHrDialog("attendance", query);
  const t = await getTranslations("web.business.hrPayroll.attendance");
  const [result, employees, cities] = await Promise.all([
    getAttendance(locale, filters),
    dialog ? getEmployeeOptions(locale) : Promise.resolve([]),
    dialog ? getWizardCities(locale) : Promise.resolve([]),
  ]);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <HrPageHeader kind="attendance" />
      {notice ? <HrNoticeBanner kind="attendance" notice={notice} /> : null}
      <HrToolbar kind="attendance" filters={filters} addLabel={t("add")} />
      {result.state === "error" ? (
        <HrError kind="attendance" filters={filters} />
      ) : (
        <HrCard kind="attendance" list={result} filters={filters} addLabel={t("add")}>
          <AttendanceTable rows={result.rows} filters={filters} />
        </HrCard>
      )}
      {dialog?.type === "add" ? (
        <AttendanceDialog filters={filters} employees={employees} cities={cities} />
      ) : null}
    </div>
  );
}
