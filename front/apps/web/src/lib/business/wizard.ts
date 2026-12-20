import type { Option } from "./properties";
import { isUuid } from "./query";

/**
 * The "add property / unit" wizard of the business area (18 steps after an intro). The state is
 * a plain object, saved as a local draft (per account, in localStorage) by "Save and exit", and
 * sent at the end as ONE `POST /business/property/add` (withunew-back AddWizardDto), then the
 * photos with `PUT /business/unit/updateImages/:id` (see ./wizard-actions.ts).
 *
 * Every field of the design is kept in the state and `wizardBody` lists what is sent: furnished
 * (`furnished`), the deposit percent (`deposit`, a percent of the booking total in the backend)
 * and the hour price next to the day price (`hour_price`) included. Pure functions only: the
 * page, the server action and the tests share them.
 */

export const WIZARD_STEPS = [
  "start",
  "classification",
  "stayType",
  "guests",
  "amenities",
  "photos",
  "title",
  "location",
  "address",
  "vibe",
  "booking",
  "prices",
  "weekend",
  "services",
  "discounts",
  "entry",
  "host",
  "preview",
] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];
/** Steps are numbered 1..18 as in the design ("n / 18"); 0 is the intro. */
export const LAST_STEP = WIZARD_STEPS.length;

export const stepName = (step: number): WizardStep | null => WIZARD_STEPS[step - 1] ?? null;

export type WizardMode = "property" | "unit";
export type Furnishing = "furnished" | "unfurnished";
export type WeekendDay = "thursday" | "friday" | "saturday";
export const WEEKEND_DAYS: readonly WeekendDay[] = ["thursday", "friday", "saturday"];

export type NewService = { name: string; price: string };

export type WizardDraft = {
  /** Version of the saved shape; a draft of another version is dropped. */
  v: 1;
  step: number;
  mode: WizardMode | null;
  /** Existing property of the owner (mode `unit`). */
  propertyId: string;
  furnishing: Furnishing | null;
  unitNumber: string;
  categoryId: string;
  guests: number;
  /** Amenities, safety items and special features: all `all_features` ids. */
  features: string[];
  title: string;
  description: string;
  lat: string;
  lng: string;
  street: string;
  building: string;
  city: string;
  neighborhood: string;
  zipCode: string;
  /** Vibe (`unit_main_descriptions`). */
  mainItems: string[];
  /** Highlights the owner puts on the place (`exceptions`). */
  exceptions: string[];
  reservationType: "auto" | "request" | null;
  dailyOn: boolean;
  dailyPrice: string;
  hourlyOn: boolean;
  hourlyPrice: string;
  limitBooking: boolean;
  minBooking: string;
  maxBooking: string;
  weekendOn: boolean;
  weekendMode: "same" | "perDay";
  weekendPrice: string;
  weekendDays: Record<WeekendDay, string>;
  depositOn: boolean;
  depositPercent: string;
  /** Saved services of the owner offered with this unit. */
  services: string[];
  newServices: NewService[];
  /** Ticked discounts (`long_prices` id -> percent). */
  discounts: Record<string, string>;
  entryMethodId: string;
  hostingId: string;
  checkIn: string;
  checkOut: string;
  houseRules: string;
};

export const TITLE_MAX = 30;
export const DESCRIPTION_MAX = 2500;
export const RULES_MAX = 5000;
export const GUESTS_MAX = 100;
export const MIN_GALLERY = 5;
const SHORT_MAX = 100;
const TEXT_MAX = 255;
const PRICE_MAX = 10_000_000;
const DURATION_MAX = 1000;

export function emptyDraft(): WizardDraft {
  return {
    v: 1,
    step: 0,
    mode: null,
    propertyId: "",
    furnishing: null,
    unitNumber: "",
    categoryId: "",
    guests: 1,
    features: [],
    title: "",
    description: "",
    lat: "",
    lng: "",
    street: "",
    building: "",
    city: "",
    neighborhood: "",
    zipCode: "",
    mainItems: [],
    exceptions: [],
    reservationType: null,
    dailyOn: true,
    dailyPrice: "",
    hourlyOn: false,
    hourlyPrice: "",
    limitBooking: false,
    minBooking: "",
    maxBooking: "",
    weekendOn: false,
    weekendMode: "same",
    weekendPrice: "",
    weekendDays: { thursday: "", friday: "", saturday: "" },
    depositOn: false,
    depositPercent: "",
    services: [],
    newServices: [],
    discounts: {},
    entryMethodId: "",
    hostingId: "",
    checkIn: "",
    checkOut: "",
    houseRules: "",
  };
}

/** Choices of the wizard, from `GET /business/allFeatures` (./wizard-lookups.ts). */
export type WizardOption = Option & { description?: string | null };
export type SavedService = { id: string; name: string; ide: number; price: number };
export type WizardLookups = {
  properties: Option[];
  categories: WizardOption[];
  amenities: Option[];
  safety: Option[];
  exceptional: Option[];
  mainItems: Option[];
  exceptions: Option[];
  longPrices: WizardOption[];
  hostings: Option[];
  entryMethods: Option[];
  services: SavedService[];
};
/** A city of `GET /business/translatedConfig` with its centre, for the map search. */
export type WizardCity = { name: string; lat: number; lng: number };

/** Picked files are not part of the draft; the checks only need how many there are. */
export type WizardPhotos = { cover: boolean; gallery: number };

export type WizardContext = {
  /** Null on the server: the backend checks the ids against its tables. */
  lookups: WizardLookups | null;
  photos: WizardPhotos;
};

export type WizardErrorCode =
  | "required"
  | "too_long"
  | "integer"
  | "number"
  | "min"
  | "max"
  | "time"
  | "invalid"
  | "photos_min"
  | "order"
  /** A name or address line without any letter (".."). */
  | "letters"
  /** The unit number is used by another unit of the property (answered on submit). */
  | "taken";
export type WizardErrors = Partial<Record<string, WizardErrorCode>>;

/** Address steps belong to the property: a unit of an existing property skips them. */
export function isSkipped(step: number, draft: Pick<WizardDraft, "mode">): boolean {
  const name = stepName(step);
  return draft.mode === "unit" && (name === "location" || name === "address");
}

export function nextStep(step: number, draft: Pick<WizardDraft, "mode">): number {
  let next = step + 1;
  while (next < LAST_STEP && isSkipped(next, draft)) next += 1;
  return Math.min(next, LAST_STEP);
}

export function prevStep(step: number, draft: Pick<WizardDraft, "mode">): number {
  let prev = step - 1;
  while (prev > 1 && isSkipped(prev, draft)) prev -= 1;
  return Math.max(prev, 0);
}

const INT = /^\d+$/;
const DECIMAL = /^\d+(\.\d{1,2})?$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A whole number typed as text, within a range. */
function intProblem(value: string, min: number, max: number): WizardErrorCode | null {
  const v = value.trim();
  if (v === "") return "required";
  if (!INT.test(v)) return "integer";
  const n = Number(v);
  if (n < min) return "min";
  if (n > max) return "max";
  return null;
}

/** An amount with up to 2 decimals, within a range. */
function decimalProblem(value: string, min: number, max: number): WizardErrorCode | null {
  const v = value.trim();
  if (v === "") return "required";
  if (!DECIMAL.test(v)) return "number";
  const n = Number(v);
  if (n < min) return "min";
  if (n > max) return "max";
  return null;
}

/** `lat`/`lng` as typed, or picked on the map. */
function coordinateProblem(value: string, limit: number): WizardErrorCode | null {
  const v = value.trim();
  if (v === "") return null;
  const n = Number(v);
  if (!/^-?\d+(\.\d+)?$/.test(v) || Math.abs(n) > limit) return "invalid";
  return null;
}

function textProblem(value: string, max: number, required: boolean): WizardErrorCode | null {
  const v = value.trim();
  if (required && v === "") return "required";
  return v.length > max ? "too_long" : null;
}

/** One Arabic or Latin letter: names and address lines need one (owner-approved, QA B5). */
const LETTER = /(?=\p{L})[\p{Script=Arabic}\p{Script=Latin}]/u;
export const hasLetter = (value: string) => LETTER.test(value);

/** `textProblem`, then a filled value without a letter is refused. */
function namedProblem(value: string, max: number, required: boolean): WizardErrorCode | null {
  const problem = textProblem(value, max, required);
  if (problem) return problem;
  return value.trim() !== "" && !hasLetter(value) ? "letters" : null;
}

/** `HH:MM`, required (owner-approved, QA B4). */
function timeProblem(value: string): WizardErrorCode | null {
  if (value === "") return "required";
  return TIME.test(value) ? null : "time";
}

/** A choice of a lookup: required when the list has options, and one of them. */
function choiceProblem(id: string, options: Option[] | null): WizardErrorCode | null {
  if (options === null) return id === "" || isUuid(id) ? null : "invalid";
  if (options.length === 0) return null;
  if (id === "") return "required";
  return options.some((o) => o.id === id) ? null : "invalid";
}

function idsProblem(ids: string[]): WizardErrorCode | null {
  return ids.every(isUuid) ? null : "invalid";
}

function put(errors: WizardErrors, field: string, code: WizardErrorCode | null) {
  if (code) errors[field] = code;
}

/** Problems of one step; the "Next" button is enabled only when there are none. */
export function stepErrors(step: number, d: WizardDraft, ctx: WizardContext): WizardErrors {
  const errors: WizardErrors = {};
  const l = ctx.lookups;
  switch (stepName(step)) {
    case "start":
      if (d.mode === null) errors.mode = "required";
      if (d.mode === "unit")
        put(
          errors,
          "propertyId",
          choiceProblem(d.propertyId, l?.properties ?? null) ??
            (d.propertyId === "" ? "required" : null),
        );
      break;
    case "classification":
      if (d.furnishing === null) errors.furnishing = "required";
      put(errors, "unitNumber", textProblem(d.unitNumber, SHORT_MAX, true));
      break;
    case "stayType":
      put(errors, "categoryId", choiceProblem(d.categoryId, l?.categories ?? null));
      break;
    case "guests":
      if (!Number.isInteger(d.guests) || d.guests < 1) errors.guests = "min";
      else if (d.guests > GUESTS_MAX) errors.guests = "max";
      break;
    case "amenities":
      put(errors, "features", idsProblem(d.features));
      break;
    case "photos":
      if (!ctx.photos.cover) errors.cover = "required";
      if (ctx.photos.gallery < MIN_GALLERY) errors.gallery = "photos_min";
      break;
    case "title":
      put(errors, "title", namedProblem(d.title, TITLE_MAX, true));
      put(errors, "description", textProblem(d.description, DESCRIPTION_MAX, false));
      break;
    case "location":
      put(errors, "lat", coordinateProblem(d.lat, 90));
      put(errors, "lng", coordinateProblem(d.lng, 180));
      if ((d.lat.trim() === "") !== (d.lng.trim() === "")) errors.lat = "invalid";
      break;
    case "address":
      put(errors, "street", namedProblem(d.street, TEXT_MAX, false));
      put(errors, "building", textProblem(d.building, SHORT_MAX, false));
      put(errors, "city", namedProblem(d.city, SHORT_MAX, true));
      put(errors, "neighborhood", textProblem(d.neighborhood, SHORT_MAX, false));
      put(errors, "zipCode", textProblem(d.zipCode, 20, false));
      break;
    case "vibe":
      put(errors, "mainItems", idsProblem(d.mainItems));
      put(errors, "exceptions", idsProblem(d.exceptions));
      break;
    case "booking":
      if (d.reservationType === null) errors.reservationType = "required";
      break;
    case "prices":
      if (!d.dailyOn && !d.hourlyOn) errors.dailyPrice = "required";
      if (d.dailyOn) put(errors, "dailyPrice", intProblem(d.dailyPrice, 1, PRICE_MAX));
      if (d.hourlyOn) put(errors, "hourlyPrice", intProblem(d.hourlyPrice, 1, PRICE_MAX));
      if (d.limitBooking) {
        put(errors, "minBooking", intProblem(d.minBooking, 1, DURATION_MAX));
        put(errors, "maxBooking", intProblem(d.maxBooking, 1, DURATION_MAX));
        if (
          !errors.minBooking &&
          !errors.maxBooking &&
          Number(d.minBooking) > Number(d.maxBooking)
        ) {
          errors.maxBooking = "order";
        }
      }
      break;
    case "weekend":
      if (d.weekendOn && d.weekendMode === "same") {
        put(errors, "weekendPrice", decimalProblem(d.weekendPrice, 1, PRICE_MAX));
      }
      if (d.weekendOn && d.weekendMode === "perDay") {
        for (const day of WEEKEND_DAYS) {
          put(errors, `weekend.${day}`, decimalProblem(d.weekendDays[day], 1, PRICE_MAX));
        }
      }
      if (d.depositOn) put(errors, "depositPercent", intProblem(d.depositPercent, 1, 100));
      break;
    case "services":
      put(errors, "services", idsProblem(d.services));
      d.newServices.forEach((s, i) => {
        put(errors, `newServices.${i}.name`, textProblem(s.name, TEXT_MAX, true));
        put(errors, `newServices.${i}.price`, decimalProblem(s.price, 0, PRICE_MAX));
      });
      break;
    case "discounts":
      for (const [id, percent] of Object.entries(d.discounts)) {
        if (!isUuid(id)) errors[`discount.${id}`] = "invalid";
        else put(errors, `discount.${id}`, intProblem(percent, 1, 100));
      }
      break;
    case "entry":
      put(errors, "entryMethodId", choiceProblem(d.entryMethodId, l?.entryMethods ?? null));
      break;
    case "host":
      put(errors, "hostingId", choiceProblem(d.hostingId, l?.hostings ?? null));
      put(errors, "checkIn", timeProblem(d.checkIn));
      put(errors, "checkOut", timeProblem(d.checkOut));
      put(errors, "houseRules", textProblem(d.houseRules, RULES_MAX, false));
      break;
    default:
      break;
  }
  return errors;
}

export const canProceed = (step: number, d: WizardDraft, ctx: WizardContext) =>
  Object.keys(stepErrors(step, d, ctx)).length === 0;

/** The first step with a problem (skipped steps are not checked), or null when all pass. */
export function firstInvalidStep(d: WizardDraft, ctx: WizardContext): number | null {
  for (let step = 1; step <= LAST_STEP; step += 1) {
    if (!isSkipped(step, d) && !canProceed(step, d, ctx)) return step;
  }
  return null;
}

const orUndefined = (value: string) => (value.trim() === "" ? undefined : value.trim());

function compact(body: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined));
}

/**
 * The prices that are sent. The backend keeps one price row per unit: `price` with its rent
 * `type`, plus `hour_price` for a unit that rents by the day and by the hour (hour bookings use
 * it). Day only: day price; hour only: hour price with type `hour`; both: day price, type `day`
 * and the hour price as `hour_price`.
 */
export function sentPrice(
  d: WizardDraft,
): { price: number; type: "day" | "hour"; hourPrice?: number } | null {
  const daily = d.dailyOn && INT.test(d.dailyPrice.trim()) ? Number(d.dailyPrice) : null;
  const hourly = d.hourlyOn && INT.test(d.hourlyPrice.trim()) ? Number(d.hourlyPrice) : null;
  if (daily !== null && hourly !== null) return { price: daily, type: "day", hourPrice: hourly };
  if (daily !== null) return { price: daily, type: "day" };
  if (hourly !== null) return { price: hourly, type: "hour" };
  return null;
}

/** `furnished` of the backend: 1 furnished, 0 unfurnished. */
function furnishedFlag(d: WizardDraft): 0 | 1 | undefined {
  if (d.furnishing === null) return undefined;
  return d.furnishing === "furnished" ? 1 : 0;
}

/** `last_week_price` rows: one per weekend day. */
function weekendRows(d: WizardDraft): { day: WeekendDay; price: string }[] | undefined {
  if (!d.weekendOn) return undefined;
  return WEEKEND_DAYS.map((day) => ({
    day,
    price: (d.weekendMode === "same" ? d.weekendPrice : d.weekendDays[day]).trim(),
  }));
}

/**
 * New services of the owner. `ide` is the owner's own service number and must be unused, so
 * the new ones continue after the highest saved one.
 */
function newServiceRows(d: WizardDraft, saved: SavedService[]) {
  if (d.newServices.length === 0) return undefined;
  const top = saved.reduce((max, s) => Math.max(max, s.ide), 0);
  return d.newServices.map((s, i) => ({
    name: s.name.trim(),
    ide: top + i + 1,
    price: s.price.trim(),
    required: 0,
  }));
}

const listOrUndefined = <T>(items: T[]) => (items.length > 0 ? [...new Set(items)] : undefined);

/**
 * Body of `POST /business/property/add` for the whole wizard:
 * - mode `property`: a new property (`nameProperty`, `location`) and its first unit;
 * - mode `unit`: a unit of the owner's property (`property_id`).
 * `savedServices` gives the numbers taken by the owner's saved services.
 */
export function wizardBody(d: WizardDraft, savedServices: SavedService[] = []) {
  const price = sentPrice(d);
  const unit = {
    num_step: 1,
    is_complete_unit: 1,
    nameUnit: d.title.trim(),
    descriptionUnit: d.description.trim(),
    furnished: furnishedFlag(d),
    num_unit: orUndefined(d.unitNumber),
    unit_category_id: orUndefined(d.categoryId),
    num_person_guest: d.guests,
    features: listOrUndefined(d.features),
    main_items: listOrUndefined(d.mainItems),
    exception: listOrUndefined(d.exceptions),
    reservation_type: d.reservationType ?? undefined,
    price: price?.price,
    type: price?.type,
    hour_price: price?.hourPrice,
    deposit:
      d.depositOn && INT.test(d.depositPercent.trim()) ? Number(d.depositPercent) : undefined,
    less_time_reservation: d.limitBooking ? Number(d.minBooking) : undefined,
    more_time_reservation: d.limitBooking ? Number(d.maxBooking) : undefined,
    last_week_price: weekendRows(d),
    long_time_prices: listOrUndefined(
      Object.entries(d.discounts).map(([id, percent]) => ({ id, price: Number(percent) })),
    ),
    selected_services: listOrUndefined(d.services),
    services: newServiceRows(d, savedServices),
    entry_method_id: orUndefined(d.entryMethodId),
    type_hosting_id: orUndefined(d.hostingId),
    access_time: orUndefined(d.checkIn),
    leaving_time: orUndefined(d.checkOut),
    house_rules: orUndefined(d.houseRules),
  };
  if (d.mode === "unit") return compact({ ...unit, property_id: d.propertyId });
  return compact({
    ...unit,
    // The design asks one title: it names the new property and its first unit.
    nameProperty: d.title.trim(),
    descriptionProperty: d.description.trim(),
    is_complete_property: 1,
    location: compact({
      city: d.city.trim(),
      neighborhood: orUndefined(d.neighborhood),
      street: orUndefined(d.street),
      building: orUndefined(d.building),
      zip_code: orUndefined(d.zipCode),
      lat: orUndefined(d.lat),
      lng: orUndefined(d.lng),
    }),
  });
}

/** Backend field names of the add call -> the wizard step that shows them. */
export const BACKEND_FIELD_STEPS: Record<string, WizardStep> = {
  property_id: "start",
  furnished: "classification",
  num_unit: "classification",
  unit_category_id: "stayType",
  num_person_guest: "guests",
  features: "amenities",
  nameUnit: "title",
  nameProperty: "title",
  descriptionUnit: "title",
  descriptionProperty: "title",
  location: "address",
  main_items: "vibe",
  exception: "vibe",
  reservation_type: "booking",
  price: "prices",
  type: "prices",
  hour_price: "prices",
  less_time_reservation: "prices",
  more_time_reservation: "prices",
  last_week_price: "weekend",
  deposit: "weekend",
  services: "services",
  selected_services: "services",
  long_time_prices: "discounts",
  entry_method_id: "entry",
  type_hosting_id: "host",
  access_time: "host",
  leaving_time: "host",
  house_rules: "host",
};

/** The step of a backend error key (`features.2`, `location.city`), or null. */
export function stepOfBackendField(key: string): number | null {
  const base = key.split(".")[0] ?? key;
  const name = BACKEND_FIELD_STEPS[key] ?? BACKEND_FIELD_STEPS[base];
  return name ? WIZARD_STEPS.indexOf(name) + 1 : null;
}

/* ---------- local draft ---------- */

export const DRAFT_PREFIX = "withu.business.add-wizard.";
export const draftKey = (accountId: string) => `${DRAFT_PREFIX}${accountId}`;

const isStr = (v: unknown): v is string => typeof v === "string";
const isBool = (v: unknown): v is boolean => typeof v === "boolean";
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isStr) : []);

/**
 * A saved draft (JSON text) -> a draft, field by field: anything missing or of the wrong type
 * takes the default, so an old or edited draft never breaks the page. Null for no draft.
 */
export function parseDraft(text: string | null): WizardDraft | null {
  if (!text) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== "object" || raw === null || (raw as { v?: unknown }).v !== 1) return null;
  const r = raw as Record<string, unknown>;
  const base = emptyDraft();
  const s = (key: keyof WizardDraft) =>
    isStr(r[key]) ? (r[key] as string) : (base[key] as string);
  const b = (key: keyof WizardDraft) =>
    isBool(r[key]) ? (r[key] as boolean) : (base[key] as boolean);
  const days = typeof r.weekendDays === "object" && r.weekendDays !== null ? r.weekendDays : {};
  const discounts =
    typeof r.discounts === "object" && r.discounts !== null && !Array.isArray(r.discounts)
      ? Object.fromEntries(Object.entries(r.discounts).filter(([, v]) => isStr(v)))
      : {};
  const step = Number(r.step);
  const guests = Number(r.guests);
  return {
    ...base,
    step: Number.isInteger(step) && step >= 0 && step <= LAST_STEP ? step : 0,
    mode: r.mode === "property" || r.mode === "unit" ? r.mode : null,
    propertyId: s("propertyId"),
    furnishing:
      r.furnishing === "furnished" || r.furnishing === "unfurnished" ? r.furnishing : null,
    unitNumber: s("unitNumber"),
    categoryId: s("categoryId"),
    guests: Number.isInteger(guests) && guests >= 1 && guests <= GUESTS_MAX ? guests : 1,
    features: strList(r.features),
    title: s("title"),
    description: s("description"),
    lat: s("lat"),
    lng: s("lng"),
    street: s("street"),
    building: s("building"),
    city: s("city"),
    neighborhood: s("neighborhood"),
    zipCode: s("zipCode"),
    mainItems: strList(r.mainItems),
    exceptions: strList(r.exceptions),
    reservationType:
      r.reservationType === "auto" || r.reservationType === "request" ? r.reservationType : null,
    dailyOn: b("dailyOn"),
    dailyPrice: s("dailyPrice"),
    hourlyOn: b("hourlyOn"),
    hourlyPrice: s("hourlyPrice"),
    limitBooking: b("limitBooking"),
    minBooking: s("minBooking"),
    maxBooking: s("maxBooking"),
    weekendOn: b("weekendOn"),
    weekendMode: r.weekendMode === "perDay" ? "perDay" : "same",
    weekendPrice: s("weekendPrice"),
    weekendDays: Object.fromEntries(
      WEEKEND_DAYS.map((day) => {
        const v = (days as Record<string, unknown>)[day];
        return [day, isStr(v) ? v : ""];
      }),
    ) as Record<WeekendDay, string>,
    depositOn: b("depositOn"),
    depositPercent: s("depositPercent"),
    services: strList(r.services),
    newServices: Array.isArray(r.newServices)
      ? r.newServices.flatMap((x) => {
          const row = typeof x === "object" && x !== null ? (x as Record<string, unknown>) : {};
          return isStr(row.name) && isStr(row.price) ? [{ name: row.name, price: row.price }] : [];
        })
      : [],
    discounts,
    entryMethodId: s("entryMethodId"),
    hostingId: s("hostingId"),
    checkIn: s("checkIn"),
    checkOut: s("checkOut"),
    houseRules: s("houseRules"),
  };
}

/** Toggles an id in a list. */
export function toggled(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}
