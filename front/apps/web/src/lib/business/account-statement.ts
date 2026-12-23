import { formatDay, formatNumber, riyadhDayOf } from "./format";
import { moneyText } from "./hr-cells";
import { isRow, num, obj, str } from "./map";
import { toDay, type SearchParams } from "./query";
import { financialRoutes } from "./routes";

/**
 * The owner's account statement ("كشف الحسابات", design A15): a read-only report of what WithU
 * received for the signed-in owner, one row per paid WithU reservation, with four summary tiles
 * and a totals row. Real backend data only (withunew-back, business token):
 * - GET business/accountStatements/myAccountStatements?phone=&unique_reservation=&from=&to=
 *   Not paginated: every matching row, newest first, plus `sums`. The admin-only per-row amounts
 *   (final_price, received_amount, tenant_commission_tax_amount) come back null for a business
 *   user; the tiles and totals use the four owner-side sums.
 * Every choice of the page is a URL search param: `?search=&from=&to=`.
 */

export const ACCOUNT_STATEMENT_API = "/api/v1/business/accountStatements/myAccountStatements";
export const STATEMENT_PATH = financialRoutes.accountStatement;

/** Columns in logical (start→end) order; in RTL the first one shows rightmost, like the design. */
export const STATEMENT_COLUMNS = [
  "reservation",
  "guest",
  "total",
  "ownerCommission",
  "commissionTax",
  "net",
  "receivedForOwner",
  "date",
] as const;
export type StatementColumn = (typeof STATEMENT_COLUMNS)[number];

export type StatementRow = {
  id: string;
  /** `unique_reservation`, the booking number (e.g. `BN000009`). */
  reservation: string | null;
  /** `tenant_name`, the guest. */
  guest: string | null;
  /** `total_price`. */
  total: number | null;
  /** `lessor_commission`, the owner commission PERCENT (e.g. 10); null when no reservation links. */
  ownerCommission: number | null;
  /** `lessor_commission_tax_amount`. */
  commissionTax: number | null;
  /** `net_price`. */
  net: number | null;
  /** `received_amount_lessor`, what WithU received for the owner. */
  receivedForOwner: number | null;
  /** `date` (`created_at`), a Laravel UTC timestamp. */
  date: string | null;
};

/** The four summary tiles, from the response `sums` (all owner-side, never null). */
export type StatementSums = {
  /** `lessor_commission_tax_amount`. */
  commissionTax: number;
  /** `received_amount_lessor`. */
  receivedForOwner: number;
  /** `net_price`. */
  net: number;
  /** `total_price`. */
  totalBookings: number;
};

export type StatementFilters = { search: string | null; from: string | null; to: string | null };

export type StatementResult =
  { state: "ok"; rows: StatementRow[]; sums: StatementSums } | { state: "error" };

export const noStatementFilters: StatementFilters = { search: null, from: null, to: null };

const MAX_SEARCH = 100;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

export function parseStatementFilters(params: SearchParams): StatementFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  let from = toDay(first(params.from));
  let to = toDay(first(params.to));
  // A reversed range is read the way it was meant.
  if (from && to && from > to) [from, to] = [to, from];
  return { search: search || null, from, to };
}

export const hasStatementFilters = (f: StatementFilters) => Boolean(f.search || f.from || f.to);

export function statementHref(f: StatementFilters): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.from) query.set("from", f.from);
  if (f.to) query.set("to", f.to);
  const text = query.toString();
  return text ? `${STATEMENT_PATH}?${text}` : STATEMENT_PATH;
}

/**
 * Normalises a Saudi mobile to the stored form `9665XXXXXXXX`, or null when the text is not one:
 * accepts `05XXXXXXXX`, `5XXXXXXXX`, `9665XXXXXXXX` and a leading `+`, spaces or dashes.
 */
export function normalisePhone(value: string): string | null {
  const clean = value.replace(/[\s-]/g, "").replace(/^\+/, "");
  if (!/^(?:9665|05|5)\d{8}$/.test(clean)) return null;
  if (clean.startsWith("9665")) return clean;
  if (clean.startsWith("05")) return `966${clean.slice(1)}`; // 05XXXXXXXX → 9665XXXXXXXX
  return `966${clean}`; // 5XXXXXXXX → 9665XXXXXXXX
}

/**
 * The backend matches `phone` and `unique_reservation` separately and exactly, so the single
 * search box has to pick one: if the text is a Saudi mobile it is a phone (normalised to the
 * stored `9665…` form), otherwise it is a booking number (trimmed, a leading `#` dropped).
 */
export function statementSearchParams(search: string | null): {
  phone?: string;
  unique_reservation?: string;
} {
  const text = search?.trim();
  if (!text) return {};
  const phone = normalisePhone(text);
  return phone ? { phone } : { unique_reservation: text.replace(/^#/, "") };
}

/** Query string of `GET …/myAccountStatements` (the heuristic above; `to` spans its whole day). */
export function statementQuery(f: StatementFilters): string {
  const query = new URLSearchParams();
  const search = statementSearchParams(f.search);
  if (search.phone) query.set("phone", search.phone);
  if (search.unique_reservation) query.set("unique_reservation", search.unique_reservation);
  if (f.from) query.set("from", f.from);
  if (f.to) query.set("to", f.to);
  return query.toString();
}

export function toStatementRow(raw: unknown): StatementRow | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  return {
    id,
    reservation: str(raw.unique_reservation),
    guest: str(raw.tenant_name),
    total: num(raw.total_price),
    ownerCommission: num(raw.lessor_commission),
    commissionTax: num(raw.lessor_commission_tax_amount),
    net: num(raw.net_price),
    receivedForOwner: num(raw.received_amount_lessor),
    date: str(raw.date) ?? str(raw.created_at),
  };
}

export function toStatementSums(raw: unknown): StatementSums {
  const sums = obj(raw);
  const n = (value: unknown) => num(value) ?? 0;
  return {
    commissionTax: n(sums.lessor_commission_tax_amount),
    receivedForOwner: n(sums.received_amount_lessor),
    net: n(sums.net_price),
    totalBookings: n(sums.total_price),
  };
}

/** `{ data: Row[], sums }` of the response (the envelope's `data`) -> rows and sums; null on a bad shape. */
export function statementDataOf(
  body: unknown,
): { rows: StatementRow[]; sums: StatementSums } | null {
  if (!isRow(body) || !Array.isArray(body.data)) return null;
  const rows = body.data.map(toStatementRow).filter((row): row is StatementRow => row !== null);
  return { rows, sums: toStatementSums(body.sums) };
}

const DASH = "-";

/** `7,800.00` (two decimals, like the design and the tiles); same formatter as the money cells. */
export const formatAmount = (value: number) => moneyText(value, "").trim();

/** The owner commission percent as text, e.g. `10%`; `-` without one (no linked reservation). */
export const ownerCommissionText = (percent: number | null) =>
  percent === null ? DASH : `${formatNumber(percent)}%`;

/** The day of a statement row (`created_at`, UTC) in app time, `DD/MM/YYYY`; `-` without one. */
export const statementDayText = (date: string | null) => formatDay(riyadhDayOf(date));

/** The text of one cell; the table shows it and the export writes it, so both always match. */
export function statementCellText(
  row: StatementRow,
  column: StatementColumn,
  currency: string,
): string {
  switch (column) {
    case "reservation":
      return row.reservation || DASH;
    case "guest":
      return row.guest || DASH;
    case "total":
      return moneyText(row.total, currency);
    case "ownerCommission":
      return ownerCommissionText(row.ownerCommission);
    case "commissionTax":
      return moneyText(row.commissionTax, currency);
    case "net":
      return moneyText(row.net, currency);
    case "receivedForOwner":
      return moneyText(row.receivedForOwner, currency);
    case "date":
      return statementDayText(row.date);
  }
}

/** The totals row as one cell per column: the "المجموع" label under the guest, then the money sums. */
export function statementTotalsCells(
  sums: StatementSums,
  currency: string,
  totalLabel: string,
): string[] {
  const money = (value: number) => moneyText(value, currency);
  return [
    "",
    totalLabel,
    money(sums.totalBookings),
    "",
    money(sums.commissionTax),
    money(sums.net),
    money(sums.receivedForOwner),
    "",
  ];
}
