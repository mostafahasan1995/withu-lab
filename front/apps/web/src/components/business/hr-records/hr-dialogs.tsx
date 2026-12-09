import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { PromoDialogHeader } from "@/components/business/pricing/promo-form";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { hrHref, type HrFilters, type HrKind } from "@/lib/business/hr-records";
import type { HrValues } from "@/lib/business/hr-records-forms";
import type { AccountOption, EmployeeOption, PlanRow } from "@/lib/business/hr-records-rows";
import type { WizardCity } from "@/lib/business/wizard";
import { AttendanceForm, BenefitForm, PlanForm } from "./hr-forms";

/** The add / edit dialogs over a list (`?add=1`, `?edit=<id>`). */

const NS = "web.business.hrPayroll";

/** The field that gets the focus when the dialog opens (ids of ./hr-forms.tsx). */
const FIRST_FIELD: Record<Exclude<HrKind, "salaries">, string> = {
  attendance: "hr-employeeId",
  entitlements: "hr-employeeId",
  insurance: "hr-name",
};

function Shell({
  kind,
  filters,
  title,
  subtitle,
  editing,
  children,
}: {
  kind: Exclude<HrKind, "salaries">;
  filters: HrFilters;
  title: string;
  subtitle: string;
  editing: boolean;
  children: ReactNode;
}) {
  const closeHref = hrHref(kind, filters);
  const titleId = `${kind}-dialog-title`;
  return (
    <PromoOverlay closeHref={closeHref} focusId={FIRST_FIELD[kind]} dialog={`${kind}-form`}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <PromoDialogHeader
          titleId={titleId}
          title={title}
          subtitle={subtitle}
          editing={editing}
          closeHref={closeHref}
        />
        {children}
      </div>
    </PromoOverlay>
  );
}

/** "إضافة حضور موظف" (design hr-attendance 00). */
export function AttendanceDialog({
  filters,
  employees,
  cities,
}: {
  filters: HrFilters;
  employees: EmployeeOption[];
  cities: WizardCity[];
}) {
  const t = useTranslations(`${NS}.attendance.dialog`);
  return (
    <Shell
      kind="attendance"
      filters={filters}
      editing={false}
      title={t("addTitle")}
      subtitle={t("addBody")}
    >
      <AttendanceForm back={hrHref("attendance", filters)} employees={employees} cities={cities} />
    </Shell>
  );
}

/** "إضافة مستحقات" (design hr-entitlements 00). */
export function BenefitDialog({
  filters,
  employees,
}: {
  filters: HrFilters;
  employees: EmployeeOption[];
}) {
  const t = useTranslations(`${NS}.entitlements.dialog`);
  return (
    <Shell
      kind="entitlements"
      filters={filters}
      editing={false}
      title={t("addTitle")}
      subtitle={t("addBody")}
    >
      <BenefitForm back={hrHref("entitlements", filters)} employees={employees} />
    </Shell>
  );
}

export function planValues(row: PlanRow | null): HrValues {
  if (!row) return {};
  const amount = (value: number | null) => (value === null ? "" : String(value));
  return {
    name: row.name,
    employeeShare: amount(row.employeeShare),
    companyShare: amount(row.companyShare),
    deductionsAccount: row.deductions?.id ?? "",
    expensesAccount: row.expenses?.id ?? "",
  };
}

/** "اضافة خطة" (design hr-insurance 00) or "تعديل الخطة" (01). */
export function PlanDialog({
  filters,
  row,
  accounts,
}: {
  filters: HrFilters;
  row: PlanRow | null;
  accounts: AccountOption[];
}) {
  const t = useTranslations(`${NS}.insurance.dialog`);
  const editing = row !== null;
  // A plan's account stays in the select even when the chart did not list it.
  const options = [...accounts];
  for (const account of [row?.deductions, row?.expenses]) {
    if (account && !options.some((option) => option.id === account.id)) {
      options.push({
        id: account.id,
        label: [account.code, account.name].filter(Boolean).join(" - ") || account.id,
      });
    }
  }
  return (
    <Shell
      kind="insurance"
      filters={filters}
      editing={editing}
      title={editing ? t("editTitle") : t("addTitle")}
      subtitle={editing ? t("editBody") : t("addBody")}
    >
      <PlanForm
        back={hrHref("insurance", filters)}
        id={row?.id}
        initial={planValues(row)}
        accounts={options}
      />
    </Shell>
  );
}
