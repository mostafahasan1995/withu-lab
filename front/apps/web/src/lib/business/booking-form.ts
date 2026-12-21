import type { Locale } from "@withu/i18n";
import {
  cleanContractHtml,
  contractEditorHtml,
  contractText,
  isBlankContract,
} from "./contract-html";
import { isRow, localized, num, obj, rentLinesOf, str, type Row } from "./map";
import { isUuid } from "./query";
import type { RentLine } from "./types";

/**
 * The "add booking" form of the owner (reception booking for one of their customers). Pure:
 * used by the form (browser) and by its server actions. Backend routes (withunew-back
 * business-reservations.controller.ts, all scoped to the signed-in owner):
 * - GET  /business/reservation/getPropertiesAndUnitsForBusiness   bookable units with their
 *        rent type, price, guests and services
 * - GET  /business/reservation/payment-methods   Cash / Bank / Network / DeferredPayment + banks
 *        (400 until the owner links a bank and a network account to the chart of accounts)
 * - GET  /business/contract                      contract templates
 * - GET  /business/CustomerList/search?username= the owner's customers; POST .../add a new one
 * - POST /business/reservation/CalculateTheReservationPrice  the quote (a one-use snapshot id);
 *        refused (400, `unit_ids`) when a unit is booked or blocked in the period
 * - POST /business/reservation/getOverlappingDaysWithHours     booked and blocked days of units
 * - POST /business/reservation/add               the booking, from the snapshot id
 */

export type RentKind = "day" | "hour";
export type DiscountKind = "percent" | "fixed";

export type ServiceOption = { id: string; name: string; price: number; required: boolean };

export type UnitOption = {
  id: string;
  title: string;
  propertyId: string;
  propertyName: string;
  rentType: RentKind | null;
  price: number | null;
  /** Most guests of the unit (`num_person_guest`; 0: not set). */
  guests: number;
  services: ServiceOption[];
};

export type NamedOption = { id: string; name: string };
/** A contract template; `content` is clean HTML for the contract editor. */
export type ContractOption = NamedOption & { content: string };
/** An owner's bank account: `name` its account name (else its bank), `bank` its bank's name. */
export type BankOption = NamedOption & { bank: string | null };
export type CustomerOption = NamedOption & { phone: string | null };

/** What the form needs from the backend. `methods` null: the owner has to link banks first. */
export type BookingFormData = {
  units: UnitOption[];
  contracts: ContractOption[];
  methods: NamedOption[] | null;
  /** Backend text that explains why the payment methods are missing. */
  methodsProblem: string | null;
  banks: BankOption[];
};

export type PaymentDraft = { methodId: string; amount: string; bankId: string };

export type BookingDraft = {
  rentType: RentKind;
  propertyId: string;
  unitIds: string[];
  /** `YYYY-MM-DD` (days) or `YYYY-MM-DDTHH:MM` (hours). */
  from: string;
  to: string;
  customer: CustomerOption | null;
  escorts: number;
  escortsChild: number;
  contractId: string;
  /** HTML of the contract editor (./contract-html.ts). */
  contract: string;
  services: string[];
  discountOn: boolean;
  discountType: DiscountKind;
  discountValue: string;
  insuranceOn: boolean;
  insurance: string;
  tax: boolean;
  couponOn: boolean;
  coupon: string;
  payments: PaymentDraft[];
};

export const emptyDraft = (): BookingDraft => ({
  rentType: "day",
  propertyId: "",
  unitIds: [],
  from: "",
  to: "",
  customer: null,
  escorts: 0,
  escortsChild: 0,
  contractId: "",
  contract: "",
  services: [],
  discountOn: false,
  discountType: "percent",
  discountValue: "",
  insuranceOn: false,
  insurance: "",
  tax: false,
  couponOn: false,
  coupon: "",
  payments: [],
});

/** Steps of the form, in order. */
export const BOOKING_STEPS = ["booking", "pricing", "payment"] as const;
export type BookingStep = (typeof BOOKING_STEPS)[number];

export type FieldCode = "required" | "invalid" | "order" | "max" | "total";
export type DraftErrors = Partial<Record<string, FieldCode>>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const MONEY = /^\d{1,9}(\.\d{1,2})?$/;
const MAX_TEXT = 20_000;
const MAX_ESCORTS = 99;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

const isMoney = (value: string) => MONEY.test(value.trim());
const moneyOf = (value: string) => (isMoney(value) ? Number(value.trim()) : null);

function msOf(value: string, kind: RentKind): number | null {
  const ok = kind === "day" ? DAY.test(value) : DAY_TIME.test(value);
  if (!ok) return null;
  const ms = Date.parse(kind === "day" ? `${value}T00:00:00Z` : `${value}:00Z`);
  return Number.isNaN(ms) ? null : ms;
}

/** Nights (days) or hours between check-in and check-out; 0 when the dates are not usable. */
export function periodCount(draft: Pick<BookingDraft, "rentType" | "from" | "to">): number {
  const from = msOf(draft.from, draft.rentType);
  const to = msOf(draft.to, draft.rentType);
  if (from === null || to === null || to <= from) return 0;
  return Math.floor((to - from) / (draft.rentType === "day" ? DAY_MS : HOUR_MS));
}

/** The units of the chosen property; units of another rent type cannot be picked with them. */
export function unitsOfProperty(units: UnitOption[], propertyId: string): UnitOption[] {
  return units.filter((unit) => unit.propertyId === propertyId);
}

/** Properties that have bookable units, by name. */
export function propertiesOf(units: UnitOption[]): NamedOption[] {
  const seen = new Map<string, string>();
  for (const unit of units)
    if (!seen.has(unit.propertyId)) seen.set(unit.propertyId, unit.propertyName);
  return [...seen].map(([id, name]) => ({ id, name }));
}

/** Most guests of the picked units together (0: none of them says). */
export function guestLimit(units: UnitOption[], ids: string[]): number {
  return units.filter((u) => ids.includes(u.id)).reduce((sum, u) => sum + u.guests, 0);
}

/** Services of the picked units: the required ones come with the booking. */
export function servicesOf(units: UnitOption[], ids: string[]) {
  const picked = units.filter((u) => ids.includes(u.id));
  return picked.flatMap((unit) => unit.services.map((service) => ({ unit, service })));
}

/** Problems of one step (empty: the step is complete). */
export function stepErrors(
  draft: BookingDraft,
  step: BookingStep,
  data: Pick<BookingFormData, "units" | "methods">,
): DraftErrors {
  const errors: DraftErrors = {};
  if (step === "booking") {
    if (!draft.propertyId) errors.propertyId = "required";
    const picked = data.units.filter((u) => draft.unitIds.includes(u.id));
    if (picked.length === 0) errors.unitIds = "required";
    else if (picked.some((u) => u.rentType !== null && u.rentType !== draft.rentType))
      errors.unitIds = "invalid";
    const from = msOf(draft.from, draft.rentType);
    const to = msOf(draft.to, draft.rentType);
    if (!draft.from) errors.from = "required";
    else if (from === null) errors.from = "invalid";
    if (!draft.to) errors.to = "required";
    else if (to === null) errors.to = "invalid";
    else if (from !== null && to <= from) errors.to = "order";
    if (!draft.customer || !isUuid(draft.customer.id)) errors.customer = "required";
    if (draft.escorts < 0 || draft.escorts > MAX_ESCORTS) errors.escorts = "invalid";
    if (draft.escortsChild < 0 || draft.escortsChild > MAX_ESCORTS) errors.escortsChild = "invalid";
  }
  if (step === "pricing") {
    if (contractText(draft.contract).length > MAX_TEXT) errors.contract = "max";
    if (draft.discountOn) {
      const value = moneyOf(draft.discountValue);
      if (value === null) errors.discountValue = draft.discountValue ? "invalid" : "required";
      else if (draft.discountType === "percent" && value > 100) errors.discountValue = "max";
    }
    if (draft.insuranceOn && moneyOf(draft.insurance) === null)
      errors.insurance = draft.insurance ? "invalid" : "required";
    if (draft.couponOn && !draft.coupon.trim()) errors.coupon = "required";
  }
  if (step === "payment") {
    const known = new Set((data.methods ?? []).map((m) => m.id));
    draft.payments.forEach((line, i) => {
      if (!known.has(line.methodId)) errors[`payments.${i}.methodId`] = "invalid";
      if (line.amount.trim() !== "" && !isMoney(line.amount))
        errors[`payments.${i}.amount`] = "invalid";
    });
  }
  return errors;
}

/** The first step with a problem, or null when the whole form is complete. */
export function firstInvalidStep(
  draft: BookingDraft,
  data: Pick<BookingFormData, "units" | "methods">,
): BookingStep | null {
  return BOOKING_STEPS.find((step) => Object.keys(stepErrors(draft, step, data)).length) ?? null;
}

/**
 * The checks the save action repeats on the server (it does not load the unit list: the backend
 * checks the units). The step to show again, or null.
 */
export function draftProblem(draft: BookingDraft): BookingStep | null {
  const from = msOf(draft.from, draft.rentType);
  const to = msOf(draft.to, draft.rentType);
  const booking =
    draft.unitIds.length > 0 &&
    draft.unitIds.every(isUuid) &&
    from !== null &&
    to !== null &&
    to > from &&
    Boolean(draft.customer && isUuid(draft.customer.id)) &&
    Number.isInteger(draft.escorts) &&
    Number.isInteger(draft.escortsChild) &&
    draft.escorts >= 0 &&
    draft.escortsChild >= 0 &&
    draft.escorts <= MAX_ESCORTS &&
    draft.escortsChild <= MAX_ESCORTS;
  if (!booking) return "booking";
  if (Object.keys(stepErrors(draft, "pricing", { units: [], methods: [] })).length)
    return "pricing";
  const payments = draft.payments.every(
    (line) => isUuid(line.methodId) && (line.amount.trim() === "" || isMoney(line.amount)),
  );
  return payments ? null : "payment";
}

const backendDate = (value: string, kind: RentKind) =>
  kind === "day" ? value : `${value.replace("T", " ")}:00`;

/** Body of `CalculateTheReservationPrice` (ReservationPriceDto). */
export function quoteBody(draft: BookingDraft): Record<string, unknown> {
  return {
    reservation_source: "reception",
    status: draft.rentType,
    unit_ids: draft.unitIds,
    additional_services: draft.services,
    from: backendDate(draft.from, draft.rentType),
    to: backendDate(draft.to, draft.rentType),
    code_coupon: draft.couponOn && draft.coupon.trim() ? draft.coupon.trim() : null,
    rent_discount_type: draft.discountOn ? draft.discountType : null,
    rent_discount_value: draft.discountOn ? moneyOf(draft.discountValue) : null,
    tax_rate: draft.tax,
    // Without the switch the backend takes the insurance of the owner's terms.
    ...(draft.insuranceOn ? { insurance: moneyOf(draft.insurance) } : {}),
    escorts: draft.escorts,
    escorts_child: draft.escortsChild,
  };
}

/** Body of `reservation/add` (AddReservationDto) from a fresh quote. */
export function addBody(draft: BookingDraft, priceId: string): Record<string, unknown> {
  return {
    reservationPrice_id: priceId,
    user_ordinary_id: draft.customer?.id,
    escorts: draft.escorts,
    escorts_child: draft.escortsChild,
    // The editor's HTML, cleaned again here (it is shown formatted on the booking page).
    contract: isBlankContract(draft.contract) ? null : cleanContractHtml(draft.contract),
    // A reception booking always sends its desk payments (an empty list: nothing paid yet).
    payment_method: draft.payments.map((line) => ({
      id: line.methodId,
      amount: moneyOf(line.amount) ?? 0,
      ...(line.bankId ? { bank_id: line.bankId } : {}),
    })),
  };
}

/* ---------- Booked and blocked days of the picked units ---------- */

/** A day the picked units cannot be booked: the whole day (`hours` empty) or some hours (`HH:00`). */
export type BookedDay = { day: string; hours: string[] };

/**
 * `getOverlappingDaysWithHours` -> the days from `today` on that are blocked or booked
 * (`[{ day, hours: [{ hour }], is_blocked, reservation_ids }]`), sorted.
 */
export function bookedDaysOf(data: unknown, today: string): BookedDay[] {
  if (!Array.isArray(data)) return [];
  return data
    .flatMap((row): BookedDay[] => {
      if (!isRow(row)) return [];
      const day = str(row.day);
      if (!day || !DAY.test(day) || day < today) return [];
      const hours = (Array.isArray(row.hours) ? row.hours : [])
        .map((h) => (isRow(h) ? str(h.hour) : str(h)))
        .filter((h): h is string => h !== null && /^\d{2}:\d{2}$/.test(h));
      const held =
        row.is_blocked === true ||
        hours.length > 0 ||
        (Array.isArray(row.reservation_ids) && row.reservation_ids.length > 0);
      return held ? [{ day, hours: [...new Set(hours)].sort() }] : [];
    })
    .sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * The booked or blocked days inside the draft's period: the nights of a day booking (check-out
 * excluded) or the days of the hours of an hour booking. Empty while the period is not complete.
 */
export function periodClashes(
  draft: Pick<BookingDraft, "rentType" | "from" | "to">,
  booked: readonly BookedDay[],
): string[] {
  const from = msOf(draft.from, draft.rentType);
  const to = msOf(draft.to, draft.rentType);
  if (from === null || to === null || to <= from || booked.length === 0) return [];
  const byDay = new Map(booked.map((b) => [b.day, b.hours]));
  const step = draft.rentType === "day" ? DAY_MS : HOUR_MS;
  const clashes = new Set<string>();
  // At most a year of slots: a longer period is refused by the quote anyway.
  for (let t = from, n = 0; t < to && n < 9000; t += step, n += 1) {
    const iso = new Date(t).toISOString();
    const day = iso.slice(0, 10);
    const hours = byDay.get(day);
    if (!hours) continue;
    if (draft.rentType === "day" || hours.length === 0 || hours.includes(iso.slice(11, 16)))
      clashes.add(day);
  }
  return [...clashes];
}

/** Consecutive days as ranges, to list the booked days short: `[[from, to], …]`. */
export function dayRanges(days: readonly string[]): [string, string][] {
  const ranges: [string, string][] = [];
  for (const day of [...days].sort()) {
    const last = ranges[ranges.length - 1];
    const next = last ? new Date(Date.parse(`${last[1]}T00:00:00Z`) + DAY_MS) : null;
    if (last && next && next.toISOString().slice(0, 10) === day) last[1] = day;
    else ranges.push([day, day]);
  }
  return ranges;
}

/** Sum of the desk payments typed so far. */
export function paidOf(draft: Pick<BookingDraft, "payments">): number {
  const cents = draft.payments.reduce(
    (sum, line) => sum + Math.round((moneyOf(line.amount) ?? 0) * 100),
    0,
  );
  return cents / 100;
}

/** The price of the booking, from the quote. */
export type Quote = {
  lines: RentLine[];
  total: number | null;
  discount: number | null;
  tax: number | null;
  taxRate: number | null;
  insurance: number | null;
  final: number | null;
};

/** `CalculateTheReservationPrice` answer -> the summary of the form. */
export function quoteOf(data: unknown, locale: Locale): Quote | null {
  if (!isRow(data)) return null;
  const units = Array.isArray(data.details_unit_prices)
    ? data.details_unit_prices.filter(isRow)
    : [];
  const discount = units.reduce((sum, unit) => sum + (num(unit.discount_amount) ?? 0), 0);
  const rate = num(data.state_tax);
  return {
    lines: rentLinesOf(data, locale),
    total: num(data.final_unit_price),
    discount: Math.round(discount * 100) / 100,
    tax: num(data.state_tax_amount),
    taxRate: rate && rate > 0 ? rate : null,
    insurance: num(data.insurance),
    final: num(data.final_price),
  };
}

const rentKindOf = (v: unknown): RentKind | null => (v === "day" || v === "hour" ? v : null);

/** `getPropertiesAndUnitsForBusiness` -> unit choices (rows without an id or property dropped). */
export function unitOptionsOf(data: unknown, locale: Locale): UnitOption[] {
  const list = Array.isArray(data) ? data.filter(isRow) : [];
  return list.flatMap((row): UnitOption[] => {
    const id = str(row.id);
    const property = obj(row.property);
    const propertyId = str(row.property_id) ?? str(property.id);
    if (!id || !propertyId) return [];
    const services = (Array.isArray(row.services) ? row.services.filter(isRow) : []).flatMap(
      (s): ServiceOption[] => {
        const sid = str(s.id);
        return sid
          ? [
              {
                id: sid,
                name: str(s.name) ?? "-",
                price: num(s.price) ?? 0,
                required: s.required === true || s.required === 1,
              },
            ]
          : [];
      },
    );
    return [
      {
        id,
        title: localized(row, "title", locale) ?? "-",
        propertyId,
        propertyName: localized(property, "name", locale) ?? "-",
        rentType: rentKindOf(row.rent_type),
        price: num(row.price),
        guests: Math.max(0, num(row.num_person_guest) ?? 0),
        services,
      },
    ];
  });
}

/** `payment-methods` -> methods and banks (`account_name`, `bank_name`). */
export function paymentOptionsOf(data: unknown): Pick<BookingFormData, "methods" | "banks"> {
  const row = obj(data);
  const list = (value: unknown) => (Array.isArray(value) ? value.filter(isRow) : []);
  const methods = list(row.paymentMethods).flatMap((item): NamedOption[] => {
    const id = str(item.id);
    const name = str(item.name);
    return id && name ? [{ id, name }] : [];
  });
  const banks = list(row.banks).flatMap((item): BankOption[] => {
    const id = str(item.id);
    const bank = str(item.bank_name);
    const name = str(item.account_name) ?? bank;
    return id && name ? [{ id, name, bank }] : [];
  });
  return { methods, banks };
}

/**
 * How a bank account is named in the lists: its bank (design 07: «بنك الراجحي»), with the
 * account name when another account of the list is at the same bank; the account name when the
 * bank is not known.
 */
export function bankLabel(bank: BankOption, all: readonly BankOption[]): string {
  if (!bank.bank) return bank.name;
  const twin = all.some((other) => other.id !== bank.id && other.bank === bank.bank);
  return twin && bank.name !== bank.bank ? `${bank.bank} — ${bank.name}` : bank.bank;
}

/** The desk payment methods of the design (cash, bank transfer, card), in its order. */
export const DESK_METHODS = ["Cash", "Bank", "Network"] as const;

/** The backend's booking methods the form offers, in the design's order. */
export function deskMethods(methods: readonly NamedOption[]): NamedOption[] {
  return DESK_METHODS.flatMap((name) => methods.filter((m) => m.name === name));
}

/** `business/contract` (a page or a list) -> active templates, their HTML cleaned for the editor. */
export function contractOptionsOf(data: unknown): ContractOption[] {
  const list: unknown[] = Array.isArray(data)
    ? data
    : isRow(data) && Array.isArray(data.data)
      ? data.data
      : [];
  // Templates switched off by the owner are not offered.
  return list.filter(isRow).flatMap((row) => {
    const id = str(row.id);
    return id && row.active !== false && row.active !== 0
      ? [
          {
            id,
            name: str(row.name) ?? str(row.title) ?? "-",
            content: contractEditorHtml(str(row.content) ?? ""),
          },
        ]
      : [];
  });
}

/** `CustomerList/search` or `CustomerList/add` -> customers (the tenant account id is the key). */
export function customerOptionsOf(data: unknown): CustomerOption[] {
  const list: unknown[] = Array.isArray(data)
    ? data
    : isRow(data) && Array.isArray(data.data)
      ? data.data
      : isRow(data)
        ? [data]
        : [];
  return list.filter(isRow).flatMap((row: Row) => {
    const id = str(row.user_ordinary_id);
    const name = str(row.username) ?? str(row.company_name);
    return id && name ? [{ id, name, phone: str(row.phone) }] : [];
  });
}

/** Payment methods that need a bank account picked. */
export const needsBank = (name: string) => name === "Bank" || name === "Network";

/** The draft the form sends to its server actions (JSON), or null when it is not one. */
export function parseDraft(text: string | null): BookingDraft | null {
  // The contract is HTML now: room for a long contract with its formatting.
  if (!text || text.length > 400_000) return null;
  try {
    const value: unknown = JSON.parse(text);
    if (!isRow(value)) return null;
    const base = emptyDraft();
    const merged = { ...base, ...value } as BookingDraft;
    const ok =
      (merged.rentType === "day" || merged.rentType === "hour") &&
      Array.isArray(merged.unitIds) &&
      Array.isArray(merged.services) &&
      Array.isArray(merged.payments) &&
      typeof merged.from === "string" &&
      typeof merged.to === "string";
    return ok ? merged : null;
  } catch {
    return null;
  }
}
