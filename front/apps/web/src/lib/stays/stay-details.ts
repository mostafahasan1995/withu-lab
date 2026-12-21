import { riyadhDayOf } from "@/lib/business/format";
import { displayHtml } from "@/lib/business/rich-html";
import { mediaSrc, videoSrc } from "@/lib/media";

/**
 * The public stay details page (/[locale]/stays/[id]): view models built from the backend
 * answers, the calendar rules of the booking box, the quote lines and the checkout link.
 * Pure (no fetching): ./stay-data.ts reads the backend, ./stay-actions.ts writes to it.
 *
 * Backend routes (all public; an ordinary user's token only adds `favorite_status`):
 * - GET  /showUnitById/:id                              the unit, its owner, reviews, terms
 * - POST /reservation/getOverlappingDaysWithHours       `{units_id}` -> blocked / booked days
 * - POST /reservation/CalculateTheReservationPrice      the quote of the booking box
 */

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const list = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);
const named = (v: unknown, key = "name"): string | null => (isRow(v) ? str(v[key]) : null);

export type RentMode = "day" | "hour";

/** Bucket of the host's median reply time (backend `response_time`). */
export type ResponseTime = "within_hour" | "within_few_hours" | "within_day" | "more_than_day";
export const RESPONSE_TIMES: ResponseTime[] = [
  "within_hour",
  "within_few_hours",
  "within_day",
  "more_than_day",
];

export type StayReview = {
  id: string;
  name: string;
  /** `YYYY-MM-DD` (app time). */
  date: string | null;
  rating: number;
  text: string;
};

export type RatingKey = "cleanliness" | "accuracy" | "checkIn" | "communication" | "value";
export const RATING_KEYS: RatingKey[] = [
  "accuracy",
  "checkIn",
  "communication",
  "cleanliness",
  "value",
];

export type StayService = { id: string; name: string; price: number; required: boolean };

export type StayDetails = {
  id: string;
  title: string;
  city: string | null;
  district: string | null;
  category: string | null;
  unitType: string | null;
  hosting: string | null;
  /** Same-origin photo URLs: the cover first, then the gallery. */
  photos: string[];
  /** Same-origin URL of the unit's video, or null. */
  video: string | null;
  /** Instant booking ("auto"), else the host accepts each request. */
  instant: boolean;
  /** Most guests (0 when the host did not say). */
  capacity: number;
  /** Bedrooms, beds, bathrooms... as the unit has them. */
  counts: { name: string; count: number }[];
  description: string | null;
  mainItems: string[];
  facilities: { features: string[]; safety: string[]; exceptional: string[] };
  houseRules: string | null;
  exceptions: string[];
  /** `HH:mm` or null. */
  checkIn: string | null;
  checkOut: string | null;
  entryMethod: string | null;
  /** Night price (day rent) and hour price; null when the unit is not rented that way. */
  nightPrice: number | null;
  hourPrice: number | null;
  /** Shortest and longest stay in nights or hours (0: no limit). */
  minStay: number;
  maxStay: number;
  offer: { type: "percent" | "fixed"; value: number; to: string | null } | null;
  deal: { price: number; until: string | null } | null;
  /** Deposit percent (0: none). */
  deposit: number;
  services: StayService[];
  rating: { overall: number; count: number; scores: Record<RatingKey, number> } | null;
  reviews: StayReview[];
  location: { latitude: number; longitude: number } | null;
  host: {
    id: string | null;
    name: string;
    responseRate: number | null;
    responseTime: ResponseTime | null;
  };
  terms: {
    conditions: string | null;
    /** Refundable insurance amount, only when the host asks for it. */
    insurance: number | null;
    cancellationPolicy: string | null;
    /** Free cancellation up to N days before arrival, only when the host offers it. */
    freeCancellationDays: number | null;
  };
  favourite: boolean;
};

/** `HH:mm:ss` -> `HH:mm`. */
const timeOf = (v: unknown): string | null => {
  const text = str(v);
  return text && /^\d{2}:\d{2}/.test(text) ? text.slice(0, 5) : null;
};

/** Translated text of a row (`translated_data[key]`), else the stored text. */
const textOf = (row: Row, key: string): string | null =>
  (isRow(row.translated_data) ? str(row.translated_data[key]) : null) ?? str(row[key]);

/** `GET /showUnitById/:id` `data` -> the page's view model; null when it is not a unit. */
export function toStayDetails(data: unknown, dir: "rtl" | "ltr"): StayDetails | null {
  if (!isRow(data)) return null;
  const id = str(data.id);
  if (!id) return null;
  const property = isRow(data.property) ? data.property : {};
  const location = isRow(property.location) ? property.location : {};
  const owner = isRow(property.user) ? property.user : {};
  const terms = isRow(owner.terms_conditions_user) ? owner.terms_conditions_user : {};
  const price = isRow(data.price) ? data.price : {};
  const hourly = price.type === "hour";
  const lat = num(location.lat);
  const lng = num(location.lng);

  const photos = [
    mediaSrc(data["main-image"]),
    ...list(data.images).map((image) => mediaSrc(image.url)),
  ].filter((src, i, all): src is string => src !== null && all.indexOf(src) === i);
  const video = list(data.images)
    .map((image) => videoSrc(image.video))
    .find((src) => src !== null);

  const features = (key: string) =>
    list(data[key]).flatMap((row) => (str(row.name) ? [String(row.name).trim()] : []));
  const offer = isRow(data.current_offer) ? data.current_offer : null;
  const offerValue = offer ? num(offer.value_offer) : null;
  const deal = isRow(data.current_deal) ? data.current_deal : null;
  const dealPrice = deal ? num(deal.price) : null;
  const ratingRow = isRow(data.rating_details) ? data.rating_details : {};
  const reviewCount = num(ratingRow.total_reviewers) ?? 0;
  const responseTime = str(owner.response_time);

  return {
    id,
    title: textOf(data, "title") ?? "",
    city:
      (isRow(location.translated_data) ? str(location.translated_data.city) : null) ??
      str(location.city),
    district:
      (isRow(location.translated_data) ? str(location.translated_data.neighborhood) : null) ??
      str(location.neighborhood),
    category: named(data.category),
    unitType: named(data.unit_type),
    hosting: named(data.type_hosting),
    photos,
    video: video ?? null,
    instant: data.reservation_type !== "request",
    capacity: Math.max(0, num(data.num_person_guest) ?? 0),
    counts: list(data.get_main_infofor_unit).flatMap((row) => {
      const name = str(row.name);
      const count = num(row.count);
      return name && count !== null && count > 0 ? [{ name, count }] : [];
    }),
    description: textOf(data, "description"),
    mainItems: list(data.main_items).flatMap((row) =>
      str(row.name) ? [String(row.name).trim()] : [],
    ),
    facilities: {
      features: features("feature"),
      safety: features("safetyElements"),
      exceptional: features("exceptional_feature"),
    },
    houseRules: textOf(data, "house_rules"),
    exceptions: list(data.exceptions).flatMap((row) => {
      const title = str(row.title) ?? str(row.name);
      return title ? [title] : [];
    }),
    checkIn: timeOf(data.access_time),
    checkOut: timeOf(data.leaving_time),
    entryMethod: named(data.entry_method),
    nightPrice: hourly ? null : num(price.price),
    hourPrice: hourly ? num(price.price) : positive(num(price.hour_price)),
    minStay: Math.max(0, num(data.less_time_reservation) ?? 0),
    maxStay: Math.max(0, num(data.more_time_reservation) ?? 0),
    offer:
      offer && offerValue !== null && offerValue > 0
        ? {
            type: offer.type_offer === "fixed" ? "fixed" : "percent",
            value: offerValue,
            to: str(offer.to),
          }
        : null,
    deal: deal && dealPrice !== null ? { price: dealPrice, until: str(deal.expire_at) } : null,
    deposit: Math.max(0, num(data.deposit) ?? 0),
    services: list(data.additional_services).flatMap((row) => {
      const serviceId = str(row.id);
      const name = str(row.name);
      const amount = num(row.price);
      return serviceId && name && amount !== null
        ? [
            {
              id: serviceId,
              name,
              price: amount,
              required: row.required === 1 || row.required === true,
            },
          ]
        : [];
    }),
    rating:
      reviewCount > 0
        ? {
            overall: num(ratingRow.current_overall_rating) ?? 0,
            count: reviewCount,
            scores: {
              cleanliness: num(ratingRow.cleanliness) ?? 0,
              accuracy: num(ratingRow.accuracy) ?? 0,
              checkIn: num(ratingRow.check_in) ?? 0,
              communication: num(ratingRow.communication) ?? 0,
              value: num(ratingRow.value) ?? 0,
            },
          }
        : null,
    // Newest first.
    reviews: list(data.reviews)
      .flatMap((row): StayReview[] => {
        const reviewId = str(row.id);
        if (!reviewId) return [];
        const user = isRow(row.user_ordinary) ? row.user_ordinary : {};
        const translated = isRow(row.translated_data) ? str(row.translated_data.reason) : null;
        return [
          {
            id: reviewId,
            name: str(user.username) ?? str(user.company_name) ?? "",
            date: riyadhDayOf(str(row.created_at)),
            rating: num(row.rating) ?? 0,
            text: translated ?? str(row.reason) ?? "",
          },
        ];
      })
      .reverse(),
    location:
      lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
        ? { latitude: lat, longitude: lng }
        : null,
    host: {
      id: str(owner.id),
      name: str(owner.company_name) ?? str(owner.username) ?? "",
      responseRate: num(owner.response_rate),
      responseTime: RESPONSE_TIMES.find((bucket) => bucket === responseTime) ?? null,
    },
    terms: {
      conditions: displayHtml(str(terms.conditions), dir),
      insurance: truthy(terms.insurance) ? positive(num(terms.insurance_value)) : null,
      cancellationPolicy: displayHtml(str(terms.cancellation_policy), dir),
      freeCancellationDays: truthy(terms.number_cancellation_days)
        ? positive(num(terms.number_cancellation_days_value))
        : null,
    },
    favourite: data.favorite_status === true,
  };
}

function positive(n: number | null): number | null {
  return n !== null && n > 0 ? n : null;
}
const truthy = (v: unknown) => v === true || v === 1 || v === "1";

/** Rent modes of a unit: by the night, by the hour, or both (the box then has a toggle). */
export function modesOf(stay: Pick<StayDetails, "nightPrice" | "hourPrice">): RentMode[] {
  return [
    ...(stay.nightPrice !== null ? (["day"] as const) : []),
    ...(stay.hourPrice !== null ? (["hour"] as const) : []),
  ];
}

/* ---------- calendar ---------- */

/** Blocked and booked days of the unit, from `getOverlappingDaysWithHours`. */
export type StayCalendar = {
  /** Days that are blocked or booked in any way (no night can start on them). */
  taken: string[];
  /** Days that are closed for the whole day (no hour either). */
  closed: string[];
  /** Hours (`HH:00`) blocked or booked, per day that still has free hours. */
  hours: Record<string, string[]>;
};

export const emptyCalendar: StayCalendar = { taken: [], closed: [], hours: {} };

/**
 * Calendar rows -> the box's rules. A blocked day without hours, or a day with a whole-day
 * booking, is closed; otherwise its blocked and booked hours are taken.
 */
export function toStayCalendar(data: unknown): StayCalendar {
  const taken = new Set<string>();
  const closed = new Set<string>();
  const hours: Record<string, Set<string>> = {};
  for (const row of list(data)) {
    const day = str(row.day);
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const dayHours = (Array.isArray(row.hours) ? row.hours : []).flatMap((item: unknown) => {
      const hour = typeof item === "string" ? item : isRow(item) ? str(item.hour) : null;
      return hour && /^\d{2}:\d{2}$/.test(hour) ? [hour] : [];
    });
    const booked = Array.isArray(row.reservation_ids) && row.reservation_ids.length > 0;
    taken.add(day);
    if (dayHours.length === 0 && (row.is_blocked === true || booked)) {
      closed.add(day);
    } else if (dayHours.length) {
      hours[day] = new Set([...(hours[day] ?? []), ...dayHours]);
    }
  }
  return {
    taken: [...taken].sort(),
    closed: [...closed].sort(),
    hours: Object.fromEntries(
      Object.entries(hours)
        .filter(([day]) => !closed.has(day))
        .map(([day, set]) => [day, [...set].sort()]),
    ),
  };
}

const DAY_MS = 86_400_000;
export const addDays = (day: string, n: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
export const nightsOf = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** The first taken night after `start` (a stay must check out on it at the latest), or null. */
export function firstTakenAfter(calendar: StayCalendar, start: string): string | null {
  return calendar.taken.find((day) => day > start) ?? null;
}

/**
 * Days that cannot be clicked in the day calendar: taken days cannot start a stay; while only the
 * check-in is picked, days after the next taken night cannot end it (that night can: it is the
 * check-out day).
 */
export function dayDisabled(
  calendar: StayCalendar,
  day: string,
  range: { start: string | null; end: string | null },
): boolean {
  if (range.start && !range.end && day > range.start) {
    const limit = firstTakenAfter(calendar, range.start);
    return limit !== null && day > limit;
  }
  return calendar.taken.includes(day);
}

/** Hours of a day (`00:00`-`23:00`) that are taken (blocked, booked or the whole day closed). */
export function takenHours(calendar: StayCalendar, day: string): Set<string> {
  if (calendar.closed.includes(day)) return new Set(HOURS);
  return new Set(calendar.hours[day] ?? []);
}

export const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`);

/**
 * End hours (1-24, 24 = midnight) that can close a period starting at `start` (0-23) on a day:
 * every hour from the start up to the end must be free.
 */
export function endHours(taken: Set<string>, start: number): number[] {
  const out: number[] = [];
  for (let h = start; h < 24; h += 1) {
    if (taken.has(HOURS[h]!)) break;
    out.push(h + 1);
  }
  return out;
}

/* ---------- quote ---------- */

/** What the booking box asks for: dates or a day and hours, guests and optional services. */
export type BookingChoice = {
  mode: RentMode;
  /** Day rent: check-in and check-out days. Hour rent: `from` is the day, `to` unused. */
  from: string | null;
  to: string | null;
  /** Hour rent: start hour (0-23) and end hour (1-24). */
  startHour: number | null;
  endHour: number | null;
  adults: number;
  children: number;
  services: string[];
};

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * `from` / `to` as the quote route takes them (`Y-m-d` for days, `Y-m-d H:i:s` for hours, the end
 * hour 24 being the next day's midnight); null while the choice is not complete.
 */
export function periodOf(choice: BookingChoice): { from: string; to: string } | null {
  if (choice.mode === "day") {
    return choice.from && choice.to && choice.to > choice.from
      ? { from: choice.from, to: choice.to }
      : null;
  }
  const { from: day, startHour, endHour } = choice;
  if (!day || startHour === null || endHour === null || endHour <= startHour) return null;
  const end = endHour === 24 ? `${addDays(day, 1)} 00:00:00` : `${day} ${pad(endHour)}:00:00`;
  return { from: `${day} ${pad(startHour)}:00:00`, to: end };
}

/** The checkout page with the box's choice (its query is what the checkout reads back). */
export function checkoutHref(locale: string, id: string, choice: BookingChoice): string | null {
  const period = periodOf(choice);
  if (!period) return null;
  const query = new URLSearchParams({
    mode: choice.mode,
    from: period.from,
    to: period.to,
    adults: String(choice.adults),
    children: String(choice.children),
  });
  if (choice.services.length) query.set("services", choice.services.join(","));
  return `/${locale}/stays/${encodeURIComponent(id)}/checkout?${query.toString()}`;
}

/** One line of the quote: a group of nights or hours, a service. */
export type QuoteLine =
  | { kind: "nights"; group: string; count: number; price: number; amount: number }
  | { kind: "hours"; count: number; price: number; amount: number }
  | { kind: "service"; name: string; amount: number };

export type StayQuote = {
  lines: QuoteLine[];
  /** Automatic discounts (offer, deal, long stay, new property), as a positive amount. */
  discount: number;
  fee: number;
  feePercent: number;
  vat: number;
  vatPercent: number;
  total: number;
  /** Paid now (deposit and fees) and later. */
  now: number;
  later: number;
};

/** Order of the night groups, as the booking pages list them; date groups come last. */
const GROUP_ORDER = [
  "deal",
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "other_days",
];

/** `CalculateTheReservationPrice` `data` -> the box's lines and sums; null when it is not one. */
export function toStayQuote(data: unknown): StayQuote | null {
  if (!isRow(data)) return null;
  const units = list(data.details_unit_prices);
  const total = num(data.final_price);
  if (!units.length || total === null) return null;
  const lines: QuoteLine[] = [];
  let discount = 0;
  for (const unit of units) {
    if (isRow(unit.days)) {
      const groups = Object.entries(unit.days)
        .filter((entry): entry is [string, Row] => isRow(entry[1]))
        .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
      for (const [group, row] of groups) {
        const count = num(row.count) ?? 0;
        if (count <= 0) continue;
        lines.push({
          kind: "nights",
          group,
          count,
          price: num(row.beforePrice) ?? 0,
          amount: num(row.total_price_before) ?? 0,
        });
      }
    } else if (isRow(unit.hours)) {
      lines.push({
        kind: "hours",
        count: num(unit.num_hours) ?? 0,
        price: num(unit.hours.beforePrice) ?? 0,
        amount: num(unit.total_unit_price_before) ?? 0,
      });
    }
    for (const service of list(unit.services)) {
      lines.push({
        kind: "service",
        name: str(service.name) ?? "",
        amount: num(service.price) ?? 0,
      });
    }
    discount += num(unit.discount_amount) ?? 0;
  }
  return {
    lines,
    discount: Math.round(discount * 100) / 100,
    fee: num(data.tenant_commission_amount) ?? 0,
    feePercent: num(data.tenant_commission) ?? 0,
    vat: num(data.state_tax_amount) ?? 0,
    vatPercent: num(data.state_tax) ?? 0,
    total,
    now: num(data.partial_amount) ?? 0,
    later: num(data.balance) ?? 0,
  };
}

function rank(group: string): number {
  const at = GROUP_ORDER.indexOf(group);
  return at < 0 ? GROUP_ORDER.length : at;
}

/** Reviews of one page of the reviews section (4 per page, as in the design). */
export const REVIEWS_PER_PAGE = 4;

/** Longest report text the backend takes. */
export const REPORT_MAX = 255;
/** Longest first message to the host on the page. */
export const MESSAGE_MAX = 1000;
