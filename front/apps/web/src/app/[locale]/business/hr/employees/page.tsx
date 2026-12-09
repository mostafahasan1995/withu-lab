import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmployeeDialog } from "@/components/business/hr/employee-dialog-shell";
import {
  EmployeeDeleteDialog,
  EmployeesCard,
  EmployeesError,
  EmployeesNotice,
  EmployeesToolbar,
  HrPageHeader,
} from "@/components/business/hr/employees-list";
import {
  parseEmployeeDialog,
  parseEmployeeFilters,
  parseEmployeeNotice,
} from "@/lib/business/hr-employees";
import { getEmployee, getEmployeeLookups, getEmployees } from "@/lib/business/hr-employees-data";
import type { SearchParams } from "@/lib/business/query";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.hr.employees" });
  return { title: t("meta"), robots: { index: false } };
}

/**
 * The owner's employees (design hr-photos): search, columns, pages, a menu per row, the six-step
 * add / edit dialog and the delete dialog. Every choice is a URL search param (see
 * src/lib/business/hr-employees.ts). Guarded by the business layout.
 */
export default async function BusinessEmployeesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const filters = parseEmployeeFilters(query);
  const notice = parseEmployeeNotice(query);
  const dialog = parseEmployeeDialog(query);
  const t = await getTranslations("web.business.hr.employees");
  const editing = dialog?.type === "edit";
  const [result, lookups, edited] = await Promise.all([
    getEmployees(locale, filters),
    dialog?.type === "add" || editing ? getEmployeeLookups(locale) : null,
    editing ? getEmployee(locale, dialog.id) : null,
  ]);

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <HrPageHeader title={t("title")} />
      {notice ? <EmployeesNotice notice={notice} /> : null}
      <EmployeesToolbar filters={filters} />
      {result.state === "error" ? (
        <EmployeesError filters={filters} />
      ) : (
        <EmployeesCard list={result} filters={filters} />
      )}
      {dialog?.type === "add" || editing ? (
        <EmployeeDialog
          filters={filters}
          editing={editing}
          row={edited?.state === "ok" ? edited.row : null}
          lookups={lookups}
        />
      ) : null}
      {dialog?.type === "delete" ? <EmployeeDeleteDialog id={dialog.id} filters={filters} /> : null}
    </div>
  );
}
