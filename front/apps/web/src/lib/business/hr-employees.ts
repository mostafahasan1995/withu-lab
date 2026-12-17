import { riyadhDayOf } from "./format";
import { isRow, str } from "./map";
import type { SearchParams } from "./query";
import { hrRoutes } from "./routes";

/**
 * The owner's employees ("الموظفين", design hr-photos): the list, its URLs and the six-step
 * add / edit dialog. Real backend data only (withunew-back `business/humanResourcesSection`,
 * every row scoped to the signed-in owner):
 * - GET    employee/index?search=&page=&per_page=   Laravel page; search: login name, first or last name
 * - GET    employee/show/:id                        one employee with its permissions (400: not the owner's)
 * - POST   employee/add | employee/update/:id      the fields below (JSON); `null` empties a field,
 *          `dashboard: false` removes the login (name, password, permissions)
 * - DELETE employee/delete/:id/0                   400 while the employee is another one's manager
 * - GET    employeeType/index?per_page=100          employee types (kept by the admins)
 * - GET    permission/index                         permission tree: department > section > permission
 * - GET    socialInsurance?per_page=100             the owner's social insurance plans: step 05 links
 *          the employee to one (`social_welfare` = the plan id; payroll takes the plan's employee
 *          share of basic + housing). An older value that is not one of the plans means no plan.
 * Every choice of the list is a URL search param: `?search=&hide=&page=` and one dialog at a
 * time: `?add=1`, `?edit=<id>` or `?delete=<id>`.
 */

export const EMPLOYEE_COLUMNS = [
  "number",
  "name",
  "jobTitle",
  "mobile",
  "gender",
  "birthDate",
] as const;
export type EmployeeColumn = (typeof EMPLOYEE_COLUMNS)[number];

export type Gender = "male" | "female";
export const GENDERS: readonly Gender[] = ["male", "female"];

/** Week days as the backend stores them, in the design's order (Saturday first). */
export const WEEK_DAYS = [
  "saturday",
  "friday",
  "thursday",
  "wednesday",
  "tuesday",
  "monday",
  "sunday",
] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

export type EmployeeRow = {
  id: string;
  /** `unique_id`, the readable number (`#12`). */
  number: string | null;
  firstName: string;
  lastName: string;
  /** First and last name, or the login name when both are empty. */
  name: string;
  jobTitle: string;
  mobile: string;
  gender: Gender | null;
  /** `YYYY-MM-DD`. */
  birthDate: string | null;
  employeeTypeId: string;
  ide: string;
  bankName: string;
  nationality: string;
  accountNumber: string;
  /** `HH:MM`. */
  shiftStart: string;
  shiftEnd: string;
  overtimeStart: string;
  overtimeEnd: string;
  holidays: WeekDay[];
  salary: string;
  housingAllowance: string;
  transportationAllowance: string;
  ratio: string;
  profitCommission: string;
  /** The social insurance plan id (`social_welfare`); older rows may hold other text. */
  socialWelfare: string;
  calculationMethod: string;
  managerId: string | null;
  /** The dashboard login name; null without a login. */
  loginName: string | null;
  permissionIds: string[];
};

export type EmployeeFilters = {
  /** Part of a name (first, last or login name). */
  search: string | null;
  /** Hidden columns, in EMPLOYEE_COLUMNS order. */
  hide: EmployeeColumn[];
  page: number;
};

export type EmployeesPage = { rows: EmployeeRow[]; total: number; page: number; lastPage: number };
export type EmployeesResult = ({ state: "ok" } & EmployeesPage) | { state: "error" };

export const EMPLOYEE_NOTICES = [
  "created",
  "updated",
  "deleted",
  "delete_failed",
  "delete_manager",
] as const;
export type EmployeeNotice = (typeof EMPLOYEE_NOTICES)[number];

export type EmployeeDialog =
  { type: "add" } | { type: "edit"; id: string } | { type: "delete"; id: string };

export const EMPLOYEES_PER_PAGE = 10;
const MAX_PAGE = 100_000;
const MAX_SEARCH = 50;

export const noEmployeeFilters: EmployeeFilters = { search: null, hide: [], page: 1 };

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

const oneOf = <T extends string>(list: readonly T[], value: string): T | null =>
  (list as readonly string[]).includes(value) ? (value as T) : null;

const idParam = (value: string | string[] | undefined): string | null => {
  const id = first(value).trim();
  return id && id.length <= 64 && /^[\w-]+$/.test(id) ? id : null;
};

/** URL search params -> filters. Anything invalid is dropped, never an error. */
export function parseEmployeeFilters(params: SearchParams): EmployeeFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  const page = Number.parseInt(first(params.page), 10);
  const hidden = new Set(first(params.hide).split(","));
  return {
    search: search || null,
    hide: EMPLOYEE_COLUMNS.filter((c) => hidden.has(c)),
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export const parseEmployeeNotice = (params: SearchParams): EmployeeNotice | null =>
  oneOf(EMPLOYEE_NOTICES, first(params.notice));

/** The dialog open over the list (one at a time; add wins, then edit, then delete). */
export function parseEmployeeDialog(params: SearchParams): EmployeeDialog | null {
  if (first(params.add) === "1") return { type: "add" };
  const edit = idParam(params.edit);
  if (edit) return { type: "edit", id: edit };
  const remove = idParam(params.delete);
  return remove ? { type: "delete", id: remove } : null;
}

const base = hrRoutes.employees;

/** Href of the list with these filters, optionally with a notice or a dialog open. */
export function employeesHref(
  f: EmployeeFilters,
  extra: { notice?: EmployeeNotice; dialog?: EmployeeDialog } = {},
): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.hide.length) query.set("hide", f.hide.join(","));
  if (f.page > 1) query.set("page", String(f.page));
  if (extra.notice) query.set("notice", extra.notice);
  const dialog = extra.dialog;
  if (dialog?.type === "add") query.set("add", "1");
  if (dialog?.type === "edit") query.set("edit", dialog.id);
  if (dialog?.type === "delete") query.set("delete", dialog.id);
  const text = query.toString();
  return text ? `${base}?${text}` : base;
}

/**
 * The filters of a list href sent back by a form (`back`); anything that is not a URL of this
 * list gives the plain list, so the forms cannot redirect elsewhere.
 */
export function filtersOfEmployeesHref(href: unknown): EmployeeFilters {
  if (typeof href !== "string" || (href !== base && !href.startsWith(`${base}?`))) {
    return noEmployeeFilters;
  }
  const query = new URLSearchParams(href.slice(base.length + 1));
  return parseEmployeeFilters(Object.fromEntries(query.entries()));
}

/** The same columns with one shown or hidden. */
export function toggledEmployeeColumns(
  hide: EmployeeColumn[],
  column: EmployeeColumn,
): EmployeeColumn[] {
  const next = hide.includes(column) ? hide.filter((c) => c !== column) : [...hide, column];
  return EMPLOYEE_COLUMNS.filter((c) => next.includes(c));
}

/** `GET employee/index` query of these filters. */
export function employeesQuery(f: EmployeeFilters): string {
  const query = new URLSearchParams({ page: String(f.page), per_page: String(EMPLOYEES_PER_PAGE) });
  if (f.search) query.set("search", f.search);
  return query.toString();
}

const text = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
/** `H:i:s` -> `HH:MM`. */
const hm = (v: unknown) => {
  const match = typeof v === "string" ? /^(\d{2}:\d{2})/.exec(v) : null;
  return match?.[1] ?? "";
};
/** A money / percent column (`"4800.00"`) -> `4800`, `"12.50"` -> `12.5`; "" without one. */
const amount = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? String(n) : "";
};

/** A backend employee (`employeeJson`: snake_case keys) -> row; null without an id. */
export function toEmployeeRow(raw: unknown): EmployeeRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const firstName = text(raw.first_name).trim();
  const lastName = text(raw.last_name).trim();
  const loginName = str(raw.employee_name);
  const holidays = Array.isArray(raw.holidays)
    ? WEEK_DAYS.filter((day) => (raw.holidays as unknown[]).includes(day))
    : [];
  const permissions = Array.isArray(raw.permissions) ? raw.permissions : [];
  return {
    id,
    number:
      str(raw.unique_id) ?? (typeof raw.unique_id === "number" ? String(raw.unique_id) : null),
    firstName,
    lastName,
    name: [firstName, lastName].filter(Boolean).join(" ") || loginName || "",
    jobTitle: text(raw.job_title),
    mobile: text(raw.mobile_number),
    gender: oneOf(GENDERS, text(raw.gender)),
    birthDate: typeof raw.birth_date === "string" ? riyadhDayOf(raw.birth_date) : null,
    employeeTypeId: text(raw.employee_type_id),
    ide: text(raw.ide),
    bankName: text(raw.bank_name),
    nationality: text(raw.nationality),
    accountNumber: text(raw.account_number),
    shiftStart: hm(raw.shift_start),
    shiftEnd: hm(raw.shift_end),
    overtimeStart: hm(raw.overtime_start),
    overtimeEnd: hm(raw.overtime_end),
    holidays,
    salary: amount(raw.salary),
    housingAllowance: amount(raw.housing_allowance),
    transportationAllowance: amount(raw.transportation_allowance),
    ratio: amount(raw.ratio),
    profitCommission: amount(raw.profit_commission),
    socialWelfare: text(raw.social_welfare).trim(),
    calculationMethod: text(raw.calculation_method),
    managerId: str(raw.manager_id),
    loginName,
    permissionIds: permissions
      .map((p) => (isRow(p) ? str(p.id) : null))
      .filter((pid): pid is string => pid !== null),
  };
}

/** A Laravel page of employees -> rows and pages; null when the body is not a page. */
export function employeesPageOf(body: unknown): EmployeesPage | null {
  if (!isRow(body) || !Array.isArray(body.data)) return null;
  const int = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const rows = body.data.map(toEmployeeRow).filter((row): row is EmployeeRow => row !== null);
  return {
    rows,
    total: int(body.total, rows.length),
    page: int(body.current_page, 1),
    lastPage: Math.max(1, int(body.last_page, 1)),
  };
}

/* ---------- lookups of the dialog ---------- */

export type EmployeeOption = { id: string; name: string };

export type PermissionNode = {
  id: string;
  name: string;
  sections: { id: string; name: string; permissions: { id: string; name: string }[] }[];
};

/** A social insurance plan of the owner (step 05 select). */
export type InsurancePlanOption = {
  id: string;
  name: string;
  /** Employee share %, taken from basic + housing each month; null when unknown. */
  employeeShare: number | null;
};

export type EmployeeLookups = {
  types: EmployeeOption[];
  /** The owner's employees (the manager select). */
  managers: EmployeeOption[];
  permissions: PermissionNode[];
  /** The owner's social insurance plans (first 100, newest first). */
  plans: InsurancePlanOption[];
};

/** `socialInsurance` page -> the plans of the step 05 select. */
export function insurancePlansOf(body: unknown): InsurancePlanOption[] {
  const list =
    isRow(body) && Array.isArray(body.data) ? body.data : Array.isArray(body) ? body : [];
  return list.flatMap((raw) => {
    if (!isRow(raw)) return [];
    const id = str(raw.id);
    if (!id) return [];
    const share = Number(raw.employee_share);
    return [
      {
        id,
        name: text(raw.name).trim() || id,
        employeeShare:
          raw.employee_share !== null && raw.employee_share !== "" && Number.isFinite(share)
            ? share
            : null,
      },
    ];
  });
}

/** `employeeType/index` page -> options. */
export function employeeTypesOf(body: unknown): EmployeeOption[] {
  const list =
    isRow(body) && Array.isArray(body.data) ? body.data : Array.isArray(body) ? body : [];
  return list
    .map((t) => (isRow(t) && str(t.id) ? { id: String(t.id), name: text(t.name) } : null))
    .filter((t): t is EmployeeOption => t !== null);
}

/** `permission/index` -> the tree (departments without permissions are left out). */
export function permissionTreeOf(body: unknown): PermissionNode[] {
  if (!Array.isArray(body)) return [];
  return body
    .map((main): PermissionNode | null => {
      if (!isRow(main) || !str(main.id)) return null;
      const sections = (Array.isArray(main.sub_departments) ? main.sub_departments : [])
        .map((sub) => {
          if (!isRow(sub) || !str(sub.id)) return null;
          const permissions = (Array.isArray(sub.permissions) ? sub.permissions : [])
            .map((p) => (isRow(p) && str(p.id) ? { id: String(p.id), name: text(p.name) } : null))
            .filter((p): p is { id: string; name: string } => p !== null);
          return permissions.length
            ? { id: String(sub.id), name: text(sub.name_sub_department), permissions }
            : null;
        })
        .filter((s): s is PermissionNode["sections"][number] => s !== null);
      return sections.length
        ? { id: String(main.id), name: text(main.name_main_department), sections }
        : null;
    })
    .filter((m): m is PermissionNode => m !== null);
}

/**
 * The sidebar page a section of permissions is about, as a `web.business.nav` key: the names of the
 * backend's seeded tree are `<verb>_<page>` (`show_hr_employees` -> `hrEmployees`, see
 * withunew-back prisma/sql/hr-permissions.sql). Null when the names do not name one page.
 */
export function permissionPage(names: readonly string[]): string | null {
  const pages = new Set(
    names.map((name) =>
      name
        .split("_")
        .slice(1)
        .map((word, i) => (i === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1)))
        .join(""),
    ),
  );
  const [page] = pages;
  return pages.size === 1 && page ? page : null;
}

/**
 * The sidebar group of each page, for the labels of the permission tree: a page under a section
 * header ("المحاسبة") belongs to that header, a page of a group ("الأسعار") to the group, and the
 * other pages to the owner's workspace.
 */
export function pageGroups(
  nav: readonly (
    | { key: string; section: true }
    | { key: string; children: readonly { key: string }[] }
    | { key: string; href: string }
  )[],
): Map<string, string> {
  const groups = new Map<string, string>();
  let header: string | null = null;
  for (const entry of nav) {
    if ("section" in entry) header = entry.key;
    else if ("children" in entry)
      for (const child of entry.children) groups.set(child.key, header ?? entry.key);
    else groups.set(entry.key, header ?? "workspace");
  }
  return groups;
}

/** The action word of a permission name (`add_employee` -> `add`), for its label. */
export type PermissionVerb = "show" | "add" | "edit" | "delete";
export function permissionVerb(name: string): PermissionVerb | null {
  const word = name.split(/[_\s-]/)[0]?.toLowerCase() ?? "";
  if (word === "show" || word === "view" || word === "index") return "show";
  if (word === "add" || word === "create" || word === "store") return "add";
  if (word === "edit" || word === "update") return "edit";
  if (word === "delete" || word === "destroy" || word === "remove") return "delete";
  return null;
}

/* ---------- the six-step form ---------- */

export const EMPLOYEE_STEPS = [
  "info",
  "contact",
  "salary",
  "hours",
  "insurance",
  "dashboard",
] as const;
export type EmployeeStep = (typeof EMPLOYEE_STEPS)[number];

/** Calling codes of the mobile field (Saudi first, like the design). */
export const CALLING_CODES = [
  "966",
  "971",
  "965",
  "973",
  "974",
  "968",
  "962",
  "20",
  "963",
] as const;

export type EmployeeDraft = {
  firstName: string;
  lastName: string;
  birthDate: string;
  gender: Gender;
  employeeTypeId: string;
  jobTitle: string;
  ide: string;
  managerId: string;
  callingCode: string;
  mobile: string;
  bankName: string;
  nationality: string;
  accountNumber: string;
  salary: string;
  housingAllowance: string;
  transportationAllowance: string;
  ratio: string;
  profitCommission: string;
  shiftStart: string;
  shiftEnd: string;
  holidays: WeekDay[];
  overtime: boolean;
  overtimeStart: string;
  overtimeEnd: string;
  socialWelfare: string;
  calculationMethod: string;
  dashboard: boolean;
  loginName: string;
  password: string;
  permissionIds: string[];
};

/** `966550611111` -> code `966` + `550611111`; a number without a known code keeps it all. */
export function splitMobile(stored: string): { callingCode: string; mobile: string } {
  const digits = stored.replace(/[^\d]/g, "");
  const code = [...CALLING_CODES]
    .sort((a, b) => b.length - a.length)
    .find((c) => digits.startsWith(c) && digits.length > c.length + 6);
  return code
    ? { callingCode: code, mobile: digits.slice(code.length) }
    : { callingCode: CALLING_CODES[0], mobile: digits };
}

/** Code + number as stored (`966550611111`); the national 0 prefix is dropped. Empty: "". */
export function joinMobile(callingCode: string, mobile: string): string {
  const digits = mobile.replace(/[^\d]/g, "").replace(/^0+/, "");
  return digits ? `${callingCode}${digits}` : "";
}

export function emptyEmployeeDraft(lookups: Pick<EmployeeLookups, "types">): EmployeeDraft {
  return {
    firstName: "",
    lastName: "",
    birthDate: "",
    gender: "male",
    employeeTypeId: lookups.types[0]?.id ?? "",
    jobTitle: "",
    ide: "",
    managerId: "",
    callingCode: CALLING_CODES[0],
    mobile: "",
    bankName: "",
    nationality: "",
    accountNumber: "",
    salary: "",
    housingAllowance: "",
    transportationAllowance: "",
    ratio: "",
    profitCommission: "",
    shiftStart: "",
    shiftEnd: "",
    holidays: [],
    overtime: false,
    overtimeStart: "",
    overtimeEnd: "",
    socialWelfare: "",
    calculationMethod: "",
    dashboard: false,
    loginName: "",
    password: "",
    permissionIds: [],
  };
}

/**
 * The dialog's values of a saved employee (the password is never shown). The social insurance
 * stays only when it is one of the owner's `plans`: an older value (a percent, yes / no) or a
 * removed plan means no plan.
 */
export function employeeDraftOf(
  row: EmployeeRow,
  plans: readonly Pick<InsurancePlanOption, "id">[] = [],
): EmployeeDraft {
  return {
    firstName: row.firstName,
    lastName: row.lastName,
    birthDate: row.birthDate ?? "",
    gender: row.gender ?? "male",
    employeeTypeId: row.employeeTypeId,
    jobTitle: row.jobTitle,
    ide: row.ide,
    managerId: row.managerId ?? "",
    ...splitMobile(row.mobile),
    bankName: row.bankName,
    nationality: row.nationality,
    accountNumber: row.accountNumber,
    salary: row.salary,
    housingAllowance: row.housingAllowance,
    transportationAllowance: row.transportationAllowance,
    ratio: row.ratio,
    profitCommission: row.profitCommission,
    shiftStart: row.shiftStart,
    shiftEnd: row.shiftEnd,
    holidays: row.holidays,
    overtime: Boolean(row.overtimeStart || row.overtimeEnd),
    overtimeStart: row.overtimeStart,
    overtimeEnd: row.overtimeEnd,
    socialWelfare: plans.some((plan) => plan.id === row.socialWelfare) ? row.socialWelfare : "",
    calculationMethod: row.calculationMethod,
    dashboard: row.loginName !== null,
    loginName: row.loginName ?? "",
    password: "",
    permissionIds: row.permissionIds,
  };
}

export type EmployeeFieldError =
  | "required"
  | "too_long"
  | "number"
  | "min"
  | "max_percent"
  | "date"
  | "time"
  | "phone"
  | "password_min"
  | "plan";
export type EmployeeErrors = Partial<Record<keyof EmployeeDraft, EmployeeFieldError>>;

/** Fields of each step (the order of the form, for the focus on an error). */
export const STEP_FIELDS: Record<EmployeeStep, (keyof EmployeeDraft)[]> = {
  info: [
    "firstName",
    "lastName",
    "birthDate",
    "gender",
    "employeeTypeId",
    "jobTitle",
    "ide",
    "managerId",
  ],
  contact: ["mobile", "bankName", "nationality", "accountNumber"],
  salary: ["salary", "housingAllowance", "transportationAllowance", "ratio", "profitCommission"],
  hours: ["shiftStart", "shiftEnd", "holidays", "overtime", "overtimeStart", "overtimeEnd"],
  insurance: ["socialWelfare", "calculationMethod"],
  dashboard: ["dashboard", "loginName", "password", "permissionIds"],
};

const TEXT_MAX = 255;
const NUMBER = /^\d+(\.\d{1,2})?$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PLAN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PASSWORD_MIN = 8;

/**
 * Errors of one step. The rules are the backend's (`EmployeeDto`): texts up to 255, amounts
 * >= 0, the ratio is a percent (0-100), `H:i` times, a password of 8+ characters; the social
 * insurance is one of the owner's plans (its id) or none; plus what the dialog needs: a first
 * name and a type (the list shows the name; the type is required by the backend), a login name
 * and, for a new login, a password when the dashboard switch is on, both overtime times when its
 * switch is on.
 */
export function stepErrors(
  step: EmployeeStep,
  d: EmployeeDraft,
  ctx: { hasLogin: boolean },
): EmployeeErrors {
  const e: EmployeeErrors = {};
  const textField = (key: keyof EmployeeDraft, value: string, required = false) => {
    if (required && !value.trim()) e[key] = "required";
    else if (value.trim().length > TEXT_MAX) e[key] = "too_long";
  };
  const amountField = (key: keyof EmployeeDraft, value: string, percent = false) => {
    const v = value.trim();
    if (!v) return;
    if (!NUMBER.test(v)) e[key] = Number(v) < 0 ? "min" : "number";
    else if (percent && Number(v) > 100) e[key] = "max_percent";
  };
  const timeField = (key: keyof EmployeeDraft, value: string, required = false) => {
    if (!value) {
      if (required) e[key] = "required";
    } else if (!TIME.test(value)) e[key] = "time";
  };
  switch (step) {
    case "info":
      textField("firstName", d.firstName, true);
      textField("lastName", d.lastName);
      if (d.birthDate && (!DAY.test(d.birthDate) || Number.isNaN(Date.parse(d.birthDate)))) {
        e.birthDate = "date";
      }
      if (!d.employeeTypeId) e.employeeTypeId = "required";
      textField("jobTitle", d.jobTitle);
      textField("ide", d.ide);
      break;
    case "contact": {
      const digits = d.mobile.replace(/[\s-]/g, "");
      if (digits && (!/^\d+$/.test(digits) || joinMobile(d.callingCode, digits).length > 20)) {
        e.mobile = "phone";
      }
      textField("bankName", d.bankName);
      textField("nationality", d.nationality);
      textField("accountNumber", d.accountNumber);
      break;
    }
    case "salary":
      amountField("salary", d.salary);
      amountField("housingAllowance", d.housingAllowance);
      amountField("transportationAllowance", d.transportationAllowance);
      amountField("ratio", d.ratio, true);
      amountField("profitCommission", d.profitCommission);
      break;
    case "hours":
      timeField("shiftStart", d.shiftStart);
      timeField("shiftEnd", d.shiftEnd);
      if (d.overtime) {
        timeField("overtimeStart", d.overtimeStart, true);
        timeField("overtimeEnd", d.overtimeEnd, true);
      }
      break;
    case "insurance":
      if (d.socialWelfare && !PLAN_ID.test(d.socialWelfare)) e.socialWelfare = "plan";
      textField("calculationMethod", d.calculationMethod);
      break;
    case "dashboard":
      if (d.dashboard) {
        textField("loginName", d.loginName, true);
        if (!d.password && !ctx.hasLogin) e.password = "required";
        else if (d.password && d.password.length < PASSWORD_MIN) e.password = "password_min";
      }
      break;
  }
  return e;
}

/** The first step with an error, or null when the whole form is valid. */
export function firstInvalidStep(
  d: EmployeeDraft,
  ctx: { hasLogin: boolean },
): EmployeeStep | null {
  return EMPLOYEE_STEPS.find((s) => Object.keys(stepErrors(s, d, ctx)).length > 0) ?? null;
}

/**
 * The JSON body of `employee/add` / `employee/update/:id`. Every field is sent; an empty field is
 * `null` (it empties the column on edit). The password is only sent when typed.
 */
export function employeeBody(d: EmployeeDraft): Record<string, unknown> {
  const t = (v: string) => (v.trim() ? v.trim() : null);
  const n = (v: string) => (v.trim() ? Number(v.trim()) : null);
  return {
    first_name: t(d.firstName),
    last_name: t(d.lastName),
    birth_date: d.birthDate || null,
    gender: d.gender,
    employee_type_id: d.employeeTypeId,
    job_title: t(d.jobTitle),
    ide: t(d.ide),
    manager_id: d.managerId || null,
    mobile_number: joinMobile(d.callingCode, d.mobile) || null,
    bank_name: t(d.bankName),
    nationality: t(d.nationality),
    account_number: t(d.accountNumber),
    salary: n(d.salary),
    housing_allowance: n(d.housingAllowance),
    transportation_allowance: n(d.transportationAllowance),
    ratio: n(d.ratio),
    profit_commission: n(d.profitCommission),
    shift_start: d.shiftStart || null,
    shift_end: d.shiftEnd || null,
    holidays: d.holidays,
    overtime_start: d.overtime ? d.overtimeStart || null : null,
    overtime_end: d.overtime ? d.overtimeEnd || null : null,
    social_welfare: t(d.socialWelfare),
    calculation_method: t(d.calculationMethod),
    dashboard: d.dashboard,
    ...(d.dashboard
      ? {
          employee_name: d.loginName.trim(),
          ...(d.password ? { password: d.password } : {}),
          permissionsId: d.permissionIds,
        }
      : { permissionsId: [] }),
  };
}

/** Parses the draft the dialog posts (JSON); null when it is not one. */
export function parseEmployeeDraft(json: string): EmployeeDraft | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isRow(raw)) return null;
  const empty = emptyEmployeeDraft({ types: [] });
  const out: Record<string, unknown> = { ...empty };
  for (const [key, fallback] of Object.entries(empty)) {
    const value = raw[key];
    if (typeof fallback === "string" && typeof value === "string") out[key] = value.slice(0, 1000);
    if (typeof fallback === "boolean" && typeof value === "boolean") out[key] = value;
  }
  out.gender = oneOf(GENDERS, text(raw.gender)) ?? "male";
  out.callingCode = oneOf(CALLING_CODES, text(raw.callingCode)) ?? CALLING_CODES[0];
  out.holidays = Array.isArray(raw.holidays)
    ? WEEK_DAYS.filter((day) => (raw.holidays as unknown[]).includes(day))
    : [];
  out.permissionIds = Array.isArray(raw.permissionIds)
    ? [...new Set(raw.permissionIds.filter((p): p is string => typeof p === "string"))].slice(
        0,
        500,
      )
    : [];
  return out as EmployeeDraft;
}

/** Backend fields -> the step and field of the dialog, for a backend error. */
export const EMPLOYEE_BACKEND_FIELDS: Record<
  string,
  { step: EmployeeStep; field: keyof EmployeeDraft }
> = {
  first_name: { step: "info", field: "firstName" },
  last_name: { step: "info", field: "lastName" },
  birth_date: { step: "info", field: "birthDate" },
  gender: { step: "info", field: "gender" },
  employee_type_id: { step: "info", field: "employeeTypeId" },
  job_title: { step: "info", field: "jobTitle" },
  ide: { step: "info", field: "ide" },
  manager_id: { step: "info", field: "managerId" },
  mobile_number: { step: "contact", field: "mobile" },
  bank_name: { step: "contact", field: "bankName" },
  nationality: { step: "contact", field: "nationality" },
  account_number: { step: "contact", field: "accountNumber" },
  salary: { step: "salary", field: "salary" },
  housing_allowance: { step: "salary", field: "housingAllowance" },
  transportation_allowance: { step: "salary", field: "transportationAllowance" },
  ratio: { step: "salary", field: "ratio" },
  profit_commission: { step: "salary", field: "profitCommission" },
  shift_start: { step: "hours", field: "shiftStart" },
  shift_end: { step: "hours", field: "shiftEnd" },
  holidays: { step: "hours", field: "holidays" },
  overtime_start: { step: "hours", field: "overtimeStart" },
  overtime_end: { step: "hours", field: "overtimeEnd" },
  social_welfare: { step: "insurance", field: "socialWelfare" },
  calculation_method: { step: "insurance", field: "calculationMethod" },
  employee_name: { step: "dashboard", field: "loginName" },
  password: { step: "dashboard", field: "password" },
  permissionsId: { step: "dashboard", field: "permissionIds" },
};
