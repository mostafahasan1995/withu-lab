import { riyadhDayOf } from "@/lib/business/format";
import { isUuid } from "@/lib/business/query";
import { mediaSrc } from "@/lib/media";
import { RESPONSE_TIMES, type ResponseTime } from "@/lib/stays/stay-details";

/**
 * The public host profile (/[locale]/hosts/[id], design A-03): the view model built from the
 * backend answers. Pure (no fetching): ./host-data.ts reads the backend.
 *
 * Backend routes (both public):
 * - GET /profile/:id                     `{user, review_count, average_rating}`; the user has the
 *                                        reviews about the host (newest first) and the response time
 * - GET /displayActiveUnits?owner_id=…   the host's public units (accepted, active), `search`, pages
 */

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** Units per page of «عقارات المضيف»: two rows of three. */
export const HOST_UNITS_PER_PAGE = 6;
/** Reviews shown at first, and added by each «عرض المزيد». */
export const HOST_REVIEWS_STEP = 5;
/** Longest search text sent to the backend. */
export const HOST_SEARCH_MAX = 100;

export type HostReview = {
  id: string;
  name: string;
  /** `YYYY-MM-DD` (app time). */
  date: string | null;
  rating: number;
  text: string;
};

export type HostProfile = {
  id: string;
  name: string;
  /** Same-origin URL of the host's photo (else the logo), or null: the initial is shown. */
  photo: string | null;
  about: string | null;
  /** Average of the reviews about the host (0 without reviews) and their number. */
  rating: number;
  reviewCount: number;
  /** Bucket of the host's chat reply time; null while the host has too few chats. */
  responseTime: ResponseTime | null;
  /** Newest first (the backend's order). */
  reviews: HostReview[];
};

/** `GET /profile/:id` `data` -> the page's view model; null when it is not a host. */
export function toHostProfile(data: unknown): HostProfile | null {
  if (!isRow(data) || !isRow(data.user)) return null;
  const user = data.user;
  const id = str(user.id);
  if (!id) return null;
  const reviews = (Array.isArray(user.reviews) ? user.reviews.filter(isRow) : []).flatMap(
    (row): HostReview[] => {
      const reviewId = str(row.id);
      if (!reviewId) return [];
      const reviewer = isRow(row.user_ordinary) ? row.user_ordinary : {};
      return [
        {
          id: reviewId,
          name: str(reviewer.username) ?? str(reviewer.company_name) ?? "",
          date: riyadhDayOf(str(row.created_at)),
          rating: num(row.rating) ?? 0,
          text: str(row.reason) ?? "",
        },
      ];
    },
  );
  const reviewCount = num(data.review_count) ?? reviews.length;
  return {
    id,
    name: str(user.company_name) ?? str(user.username) ?? "",
    photo: mediaSrc(user.image) ?? mediaSrc(user.logo),
    about: str(user.about),
    rating: reviewCount > 0 ? (num(data.average_rating) ?? 0) : 0,
    reviewCount,
    responseTime: RESPONSE_TIMES.find((bucket) => bucket === user.response_time) ?? null,
    reviews,
  };
}

/**
 * State of the page in its URL: `q` (search by unit name), `page` of the units, and `stay`, the
 * stay details page the visitor came from (the breadcrumb's «تفاصيل الإقامة» links back to it).
 */
export type HostPageState = { search: string; page: number; stay: string | null };

export function hostPageState(read: (key: string) => string | null | undefined): HostPageState {
  const search = (read("q") ?? "").trim().slice(0, HOST_SEARCH_MAX);
  const page = Number(read("page"));
  const stay = read("stay");
  return {
    search,
    page: Number.isInteger(page) && page > 1 ? page : 1,
    stay: stay && isUuid(stay) ? stay : null,
  };
}

/** Query string of GET /displayActiveUnits for one page of the host's units. */
export function hostUnitsQuery(hostId: string, search: string, page: number): string {
  const query = new URLSearchParams({
    owner_id: hostId,
    page: String(page),
    per_page: String(HOST_UNITS_PER_PAGE),
  });
  if (search) query.set("search", search);
  return query.toString();
}

/** Link of the page in the given state (page 1, an empty search and no stay are left out). */
export function hostPageHref(path: string, state: HostPageState): string {
  const query = new URLSearchParams();
  if (state.stay) query.set("stay", state.stay);
  if (state.search) query.set("q", state.search);
  if (state.page > 1) query.set("page", String(state.page));
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}
