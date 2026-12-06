import type { FormError } from "./properties-form";
import { isUuid, toDay } from "./query";

/**
 * The add custody dialog (design business-custody 01 / 02): its values, the same checks as the
 * backend DTO (withunew-back src/accounting/misc/dto/misc.dto.ts `PledgeDto`) plus the name of
 * the employee, and the body of `POST ERP/Accounting/pledge`:
 * `{ cash_pledge, is_hr, amount?, employee_id?, employee_name, job_title, date?, receive_place?,
 *   data_pledge: [{ address, quantity, description, notes }] }`.
 * - cash custody ("هل العهدة نقدية ؟" on): the amount is needed (0 or more, 2 decimals).
 * - HR employee ("هل الموظف مسجل في قسم الموارد البشرية ؟" on): one of the owner's employees;
 *   the server action adds that employee's name and job title, so the list shows them.
 *   Off: the typed name (needed) and job title.
 * - items: a card left fully empty is not sent; the quantity is a whole number (0 or more).
 */

export const CUSTODY_FIELD_CODES = [
  "required",
  "too_long",
  "number",
  "integer",
  "date",
  "employee",
] as const;
export type CustodyFieldCode = (typeof CUSTODY_FIELD_CODES)[number];
/** A message key of the dialog, or a backend text shown as is. */
export type CustodyFieldError = { code: CustodyFieldCode } | { text: string };

export type CustodyItemValues = {
  title: string;
  quantity: string;
  description: string;
  notes: string;
};

export type CustodyValues = {
  cash: boolean;
  amount: string;
  isHr: boolean;
  employeeId: string;
  employeeName: string;
  jobTitle: string;
  date: string;
  place: string;
  items: CustodyItemValues[];
};

export type CustodyFormState = {
  error?: FormError;
  /** Backend message (400 `{ message }`, already in the request language). */
  message?: string;
  /** By field name (`amount`, `items.0.quantity`, ...). */
  fieldErrors?: Record<string, CustodyFieldError>;
  values?: CustodyValues;
  /** Changes on every answer, so the dialog is drawn again with the returned values. */
  seq?: number;
};

export type CustodyItemBody = {
  address: string | null;
  quantity: number;
  description: string | null;
  notes: string | null;
};

export type CustodyBody = {
  cash_pledge: boolean;
  is_hr: boolean;
  amount?: number;
  employee_id?: string;
  employee_name?: string;
  job_title?: string;
  date?: string;
  receive_place?: string;
  data_pledge: CustodyItemBody[];
};

/** Backend field -> dialog field, for the backend's field errors. */
export const CUSTODY_BACKEND_FIELDS: Record<string, string> = {
  cash_pledge: "cash",
  is_hr: "isHr",
  amount: "amount",
  employee_id: "employeeId",
  employee_name: "employeeName",
  job_title: "jobTitle",
  date: "date",
  receive_place: "place",
  data_pledge: "items",
};

const ITEM_FIELDS = ["title", "quantity", "description", "notes"] as const;
const TEXT_MAX = 255;
/** `Decimal(12, 2)` of the amount. */
const AMOUNT_MAX = 9_999_999_999.99;
const AMOUNT = /^\d+(\.\d{1,2})?$/;
/** Postgres `integer` of the quantity. */
const QUANTITY_MAX = 2_147_483_647;
/** Most item cards one form takes. */
export const CUSTODY_ITEMS_MAX = 50;

export const emptyCustodyItem = (): CustodyItemValues => ({
  title: "",
  quantity: "",
  description: "",
  notes: "",
});

/** The dialog's start: cash and HR employee on, one empty item (as in design 01). */
export const newCustodyValues = (): CustodyValues => ({
  cash: true,
  amount: "",
  isHr: true,
  employeeId: "",
  employeeName: "",
  jobTitle: "",
  date: "",
  place: "",
  items: [emptyCustodyItem()],
});

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * The posted form -> values. The switches post "1" / "0"; the items post
 * `items.<n>.<field>` (any numbers, kept in their order).
 */
export function parseCustodyForm(form: FormData): CustodyValues {
  const byIndex = new Map<number, CustodyItemValues>();
  for (const [key, value] of form.entries()) {
    const match = /^items\.(\d{1,3})\.(title|quantity|description|notes)$/.exec(key);
    if (!match || typeof value !== "string") continue;
    const index = Number(match[1]);
    const item = byIndex.get(index) ?? emptyCustodyItem();
    item[match[2] as (typeof ITEM_FIELDS)[number]] = value;
    byIndex.set(index, item);
  }
  const items = [...byIndex.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, item]) => item)
    .slice(0, CUSTODY_ITEMS_MAX);
  return {
    cash: text(form, "cash") === "1",
    amount: text(form, "amount"),
    isHr: text(form, "isHr") === "1",
    employeeId: text(form, "employeeId"),
    employeeName: text(form, "employeeName"),
    jobTitle: text(form, "jobTitle"),
    date: text(form, "date"),
    place: text(form, "place"),
    items,
  };
}

type Checked =
  | { ok: true; body: CustodyBody }
  | { ok: false; fieldErrors: Record<string, { code: CustodyFieldCode }> };

const isBlankItem = (item: CustodyItemValues) => ITEM_FIELDS.every((field) => !item[field].trim());

/** Values -> the backend body, or the field errors. */
export function checkCustodyForm(values: CustodyValues): Checked {
  const errors: Record<string, { code: CustodyFieldCode }> = {};
  const set = (field: string, code: CustodyFieldCode | null) => {
    if (code) errors[field] = { code };
  };
  const long = (value: string) => (value.length > TEXT_MAX ? "too_long" : null);

  const body: CustodyBody = { cash_pledge: values.cash, is_hr: values.isHr, data_pledge: [] };

  if (values.cash) {
    const amount = values.amount.trim();
    set(
      "amount",
      !amount ? "required" : !AMOUNT.test(amount) || Number(amount) > AMOUNT_MAX ? "number" : null,
    );
    body.amount = Number(amount);
  }

  if (values.isHr) {
    const id = values.employeeId.trim();
    set("employeeId", id ? (isUuid(id) ? null : "employee") : "required");
    body.employee_id = id;
  } else {
    const name = values.employeeName.trim();
    set("employeeName", name ? long(name) : "required");
    const job = values.jobTitle.trim();
    set("jobTitle", long(job));
    body.employee_name = name;
    if (job) body.job_title = job;
  }

  const rawDate = values.date.trim();
  if (rawDate) {
    const day = toDay(rawDate);
    set("date", day ? null : "date");
    if (day) body.date = day;
  }

  const place = values.place.trim();
  set("place", long(place));
  if (place) body.receive_place = place;

  values.items.forEach((item, index) => {
    if (isBlankItem(item)) return;
    const quantity = item.quantity.trim();
    const quantityError =
      quantity && (!/^\d+$/.test(quantity) || Number(quantity) > QUANTITY_MAX) ? "integer" : null;
    set(`items.${index}.quantity`, quantityError);
    for (const field of ["title", "description", "notes"] as const) {
      set(`items.${index}.${field}`, long(item[field].trim()));
    }
    const clean = (value: string) => value.trim() || null;
    body.data_pledge.push({
      address: clean(item.title),
      quantity: quantity ? Number(quantity) : 0,
      description: clean(item.description),
      notes: clean(item.notes),
    });
  });

  return Object.keys(errors).length ? { ok: false, fieldErrors: errors } : { ok: true, body };
}
