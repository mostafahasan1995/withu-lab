import { financeRoutes } from "./routes";
import type { SearchParams } from "./query";

/**
 * Customer payments ("المدفوعات", design A16): the receipt vouchers the lessor collected from
 * their customers. A list with a search box and pages, and a details page per payment. Every
 * choice is a URL search param, so the pages render on the server and work without JavaScript:
 * `?search=&page=`.
 *
 * Backend (withunew-back src/finance/customer-payments, business token; only the owner's rows):
 * - GET business/customer-payments?page=&per_page=&search=   Laravel-style page
 * - GET business/customer-payments/:id                        one payment, null for an unknown id
 */

export const paymentsRoute = financeRoutes.payments;

const API = "/api/v1/business";

/** Backend routes of the page. */
export const paymentPaths = {
  list: `${API}/customer-payments`,
} as const;

export type PaymentFilters = {
  /** The transfer ref (`TRX-…`), the payer name, or the description. */
  search: string | null;
  page: number;
};

export type PaymentPage<Row> = {
  rows: Row[];
  /** Rows matching the search (all pages). */
  total: number;
  page: number;
  lastPage: number;
};

export type PaymentsResult<Row> =
  | ({ state: "ok" } & PaymentPage<Row>)
  | { state: "error" };

export const PAYMENTS_PER_PAGE = 10;
const MAX_PAGE = 100_000;
const MAX_SEARCH = 50;

export const noPaymentFilters: PaymentFilters = { search: null, page: 1 };

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

/** URL search params -> filters. Anything invalid is dropped, never an error. */
export function parsePaymentFilters(params: SearchParams): PaymentFilters {
  const search = first(params.search).trim().slice(0, MAX_SEARCH);
  const page = Number.parseInt(first(params.page), 10);
  return {
    search: search || null,
    page: Number.isFinite(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1,
  };
}

/** Href of the list with these filters. */
export function paymentsHref(f: PaymentFilters): string {
  const query = new URLSearchParams();
  if (f.search) query.set("search", f.search);
  if (f.page > 1) query.set("page", String(f.page));
  const text = query.toString();
  return text ? `${paymentsRoute}?${text}` : paymentsRoute;
}

/** Query of the backend list: `page`, `per_page` and `search`. */
export function paymentsListQuery(
  f: PaymentFilters,
  perPage = PAYMENTS_PER_PAGE,
): string {
  const query = new URLSearchParams();
  query.set("page", String(f.page));
  query.set("per_page", String(perPage));
  const search = f.search?.trim();
  if (search) query.set("search", search);
  return query.toString();
}
