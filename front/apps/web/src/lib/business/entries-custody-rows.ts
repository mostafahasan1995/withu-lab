import { employeeNameOf } from "./hr-adjustment-rows";
import { isRow, str, type Row } from "./map";
import { amountOf, readableNumber } from "./promos";

/**
 * Rows of the manual journal entries and custody pages, from the backend JSON (snake_case,
 * `YYYY-MM-DD` days, amounts as `"10.00"`):
 * - manual-journals: `{ id, unique_id, description, date, amount, lines_count, file }`
 * - pledge: `{ id, unique_id, employee_name, job_title, date, receive_place, amount,
 *   cash_pledge: 0|1, is_hr: 0|1, employee_id, employee: { first_name, last_name,
 *   employee_name, job_title, mobile_number, gender } | null, items?: [{ address, quantity,
 *   description, notes }] }` (`items` on GET pledge/:id only)
 * - account-tree/index: a tree `[{ id, name, code, children: [...] }]`
 * - cost-center: `[{ id, name, code }]` (all of them with `per_page=0`)
 */

export type JournalRow = {
  id: string;
  number: string | null;
  description: string | null;
  /** `YYYY-MM-DD`, or null. */
  date: string | null;
  lines: number;
  /** Total of the debit side (= the credit side). */
  amount: number | null;
};

export type CustodyRow = {
  id: string;
  number: string | null;
  /** The name typed on the custody, or its HR employee's. */
  employeeName: string | null;
  jobTitle: string | null;
  place: string | null;
  date: string | null;
};

export type CustodyItem = {
  title: string | null;
  quantity: number | null;
  description: string | null;
  notes: string | null;
};

export type CustodyDetails = CustodyRow & {
  cash: boolean;
  /** The employee is one of the HR employees (`is_hr`). */
  isHr: boolean;
  amount: number | null;
  phone: string | null;
  gender: string | null;
  items: CustodyItem[];
};

/**
 * An account of the chart, for the line's account select ("code - name"). Only a sub-account
 * (`leaf`: no sub-accounts of its own) may be chosen; the others show the tree.
 */
export type AccountOption = {
  id: string;
  code: string | null;
  name: string;
  depth: number;
  leaf: boolean;
};
export type CostCenterOption = { id: string; name: string; code: string | null };

const day = (value: unknown) => {
  const text = str(value);
  return text && /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : null;
};

const flag = (value: unknown) => value === 1 || value === true || value === "1";

export function toJournalRow(raw: unknown): JournalRow | null {
  if (!isRow(raw) || !str(raw.id)) return null;
  const lines = amountOf(raw.lines_count);
  return {
    id: String(raw.id),
    number: readableNumber(raw.unique_id),
    description: str(raw.description),
    date: day(raw.date),
    lines: lines === null ? 0 : Math.max(0, Math.trunc(lines)),
    amount: amountOf(raw.amount),
  };
}

export function toCustodyRow(raw: unknown): CustodyRow | null {
  if (!isRow(raw) || !str(raw.id)) return null;
  const employee: Row = isRow(raw.employee) ? raw.employee : {};
  return {
    id: String(raw.id),
    number: readableNumber(raw.unique_id),
    employeeName: str(raw.employee_name) ?? employeeNameOf(employee),
    jobTitle: str(raw.job_title) ?? str(employee.job_title),
    place: str(raw.receive_place),
    date: day(raw.date),
  };
}

export function toCustodyDetails(raw: unknown): CustodyDetails | null {
  const row = toCustodyRow(raw);
  if (!row || !isRow(raw)) return null;
  const employee: Row = isRow(raw.employee) ? raw.employee : {};
  const items = Array.isArray(raw.items) ? raw.items.filter(isRow) : [];
  return {
    ...row,
    cash: flag(raw.cash_pledge),
    isHr: flag(raw.is_hr),
    amount: amountOf(raw.amount),
    phone: str(employee.mobile_number),
    gender: str(employee.gender),
    items: items.map((item) => ({
      title: str(item.address),
      quantity: amountOf(item.quantity),
      description: str(item.description),
      notes: str(item.notes),
    })),
  };
}

/** The chart of accounts as a flat list in tree order (each account with its depth). */
export function accountOptionsOf(tree: unknown): AccountOption[] {
  const out: AccountOption[] = [];
  const walk = (nodes: unknown, depth: number) => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes) {
      if (!isRow(node) || !str(node.id)) continue;
      out.push({
        id: String(node.id),
        code: str(node.code) ?? (typeof node.code === "number" ? String(node.code) : null),
        name: str(node.name) ?? String(node.id),
        depth,
        leaf: !Array.isArray(node.children) || !node.children.some(isRow),
      });
      walk(node.children, depth + 1);
    }
  };
  walk(tree, 0);
  return out;
}

export function costCenterOptionsOf(body: unknown): CostCenterOption[] {
  const rows = Array.isArray(body)
    ? body
    : isRow(body) && Array.isArray(body.data)
      ? body.data
      : [];
  return rows.filter(isRow).flatMap((row) =>
    str(row.id)
      ? [
          {
            id: String(row.id),
            name: str(row.name) ?? String(row.id),
            code: str(row.code),
          },
        ]
      : [],
  );
}
