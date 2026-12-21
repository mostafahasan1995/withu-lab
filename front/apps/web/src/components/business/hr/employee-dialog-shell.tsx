import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { CloseIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { primaryLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import {
  emptyEmployeeDraft,
  employeeDraftOf,
  employeesHref,
  type EmployeeFilters,
  type EmployeeLookups,
  type EmployeeRow,
} from "@/lib/business/hr-employees";
import { EMPLOYEE_FIRST_FIELD, EmployeeWizard } from "./employee-dialog";
import { UserPlusIcon } from "./hr-icons";

/**
 * The add / edit employee dialog over the list (`?add=1`, `?edit=<id>`): header with the icon,
 * title and ✕, then the six-step body (./employee-dialog.tsx). Without the lookups (types,
 * managers, permissions) or the employee, a short note replaces the steps.
 */
export function EmployeeDialog({
  filters,
  row,
  editing,
  lookups,
}: {
  filters: EmployeeFilters;
  /** The employee to edit; null to add one (or when it could not be read, with `editing`). */
  row: EmployeeRow | null;
  editing: boolean;
  lookups: EmployeeLookups | null;
}) {
  const t = useTranslations("web.business.hr.employees.form");
  const tc = useTranslations("web.business.hr.common");
  const closeHref = employeesHref(filters);
  const problem = !lookups ? "lookups" : editing && !row ? "missing" : null;
  return (
    <PromoOverlay
      closeHref={closeHref}
      focusId={problem ? "employee-dialog-close" : EMPLOYEE_FIRST_FIELD}
      dialog="employee-form"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="employee-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[43rem] flex-col overflow-hidden rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <header className="flex items-start gap-3 border-b border-border px-5 py-4 sm:px-6">
          <span
            className={cn(
              "flex size-11 shrink-0 items-center justify-center rounded-lg border border-border",
              tones.primary,
            )}
          >
            <UserPlusIcon className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="employee-dialog-title" className="text-lg font-bold text-foreground">
              {editing ? t("editTitle") : t("addTitle")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {editing ? t("editBody") : t("addBody")}
            </p>
          </div>
          <Link
            id="employee-dialog-close"
            href={closeHref}
            scroll={false}
            aria-label={tc("close")}
            className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CloseIcon className="size-4" />
          </Link>
        </header>
        {problem ? (
          <div
            role="alert"
            data-state={problem}
            className="flex flex-col items-center gap-3 px-6 py-12 text-center"
          >
            <p className="font-bold text-destructive">{t(`problem.${problem}`)}</p>
            <Link href={closeHref} scroll={false} className={cn(primaryLink, "mt-2")}>
              {tc("back")}
            </Link>
          </div>
        ) : lookups ? (
          <EmployeeWizard
            key={row?.id ?? "new"}
            id={row?.id}
            initial={row ? employeeDraftOf(row, lookups.plans) : emptyEmployeeDraft(lookups)}
            hasLogin={row?.loginName != null}
            lookups={lookups}
            back={closeHref}
          />
        ) : null}
      </div>
    </PromoOverlay>
  );
}
