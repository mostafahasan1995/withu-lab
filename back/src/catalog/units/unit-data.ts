import Decimal from 'decimal.js';
import type { Prisma } from '../../generated/prisma/client';
import { ReservationMode } from '../../generated/prisma/client';
import { isOne, parseTime, toText } from '../common/values';

/** `rating_details` of a new unit (old `Unit::creating` hook). */
export const DEFAULT_RATING_DETAILS = {
  cleanliness: 0,
  accuracy: 0,
  check_in: 0,
  communication: 0,
  value: 0,
  overall_rating_1: 0,
  overall_rating_2: 0,
  overall_rating_3: 0,
  overall_rating_4: 0,
  overall_rating_5: 0,
  total_reviewers: 0,
  current_overall_rating: 0,
  current_badge_code: 0,
};

type Body = Record<string, unknown>;

const text = (value: unknown): string | undefined =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : undefined;

const integer = (value: unknown): number | undefined => {
  const parsed = Number(value);
  return value !== '' &&
    value !== null &&
    value !== undefined &&
    Number.isInteger(parsed)
    ? parsed
    : undefined;
};

/** A flag as JSON or a form sends it (`true`/`false`, `1`/`0`, `"1"`/`"0"`). */
const bool = (value: unknown): boolean | undefined =>
  [true, 1, '1', 'true'].includes(value as never)
    ? true
    : [false, 0, '0', 'false'].includes(value as never)
      ? false
      : undefined;

const id = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

/**
 * The fillable columns of the old `Unit` model that clients may send, read from a request body.
 * `status`, `views`, `rating_details` and the admin decision are not writable here
 * (the old model allowed them; no client needs them).
 */
export function toUnitData(source: object): Prisma.UnitUncheckedUpdateInput {
  const body = source as Body;
  const data: Prisma.UnitUncheckedUpdateInput = {
    propertyId: id(body.property_id),
    unitCategoryId: id(body.unit_category_id),
    unitTypeId: id(body.unit_type_id),
    typeHostingId: id(body.type_hosting_id),
    entryMethodId: id(body.entry_method_id),
    numUnit: text(body.num_unit)?.trim(),
    numPersonGuest: integer(body.num_person_guest),
    title: text(body.title),
    description: text(body.description),
    reservationType: reservationMode(body.reservation_type),
    deposit: decimal(body.deposit),
    furnished: bool(body.furnished),
    accessTime: time(body.access_time),
    leavingTime: time(body.leaving_time),
    houseRules: text(body.house_rules),
    numStep: integer(body.num_step),
    lessTimeReservation: integer(body.less_time_reservation),
    moreTimeReservation: integer(body.more_time_reservation),
    availabilityWindow: text(body.availability_window),
  };
  return Object.fromEntries(
    Object.entries(data).filter(([, value]) => value !== undefined),
  );
}

function reservationMode(value: unknown): ReservationMode | undefined {
  return value === 'auto' || value === 'request'
    ? ReservationMode[value]
    : undefined;
}

function decimal(value: unknown): Decimal | undefined {
  const parsed = Number(value);
  return value !== '' &&
    value !== null &&
    value !== undefined &&
    Number.isFinite(parsed)
    ? new Decimal(toText(value))
    : undefined;
}

function time(value: unknown): Date | undefined {
  return typeof value === 'string' && /^\d{2}:\d{2}$/.test(value)
    ? parseTime(value)
    : undefined;
}

/** `$data['is_complete_unit'] ?? $unit->is_complete`: the flag only moves forward on `is_complete_unit`. */
export function completeFlag(source: object, current: boolean): boolean {
  const { is_complete_unit: flag } = source as Body;
  return flag === undefined ? current : isOne(flag);
}
