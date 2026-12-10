import type {
  AllFeature,
  Deal,
  Exception,
  Image,
  LongPrice,
  Offer,
  Price,
  PriceLastWeek,
  Service,
  TypeHosting,
  UnitCategory,
  UnitMainDescription,
  UnitMainInfo,
  UnitType,
} from '../../generated/prisma/client';
import { dbDateTime } from '../../infra/http/resource-format';
import { toApiRow } from '../../common/serialization/to-api-row';
import { dateToString, flag, trimDecimal } from './values';

/** Old models hide both timestamps on most lookups. */
const STAMPS = ['createdAt', 'updatedAt'] as const;

export const presentCategory = (row: UnitCategory) => toApiRow(row, STAMPS);

export const presentType = (row: UnitType) => toApiRow(row, STAMPS);

export const presentMainInfo = (row: UnitMainInfo) => toApiRow(row, STAMPS);

export const presentMainDescription = (row: UnitMainDescription) =>
  toApiRow(row, STAMPS);

export const presentFeature = (row: AllFeature) => toApiRow(row, STAMPS);

export const presentException = (row: Exception) => toApiRow(row, STAMPS);

export const presentTypeHosting = (row: TypeHosting) => toApiRow(row, STAMPS);

export const presentImage = (row: Image) => toApiRow(row, STAMPS);

export const presentPrice = (row: Price) => ({
  ...toApiRow(row, STAMPS),
  price: trimDecimal(row.price),
  hour_price: trimDecimal(row.hourPrice),
});

export const presentPriceLastWeek = (row: PriceLastWeek) => ({
  ...toApiRow(row, STAMPS),
  price: trimDecimal(row.price),
});

/** Old `LongPrice` row: money columns were integers and are not cast. */
export const presentLongPrice = (row: LongPrice) => ({
  ...toApiRow(row, STAMPS),
  long_price: Number(row.longPrice),
});

export const presentService = (row: Service) => ({
  ...toApiRow(row),
  price: Number(row.price),
  required: flag(row.required),
});

export const presentOffer = (row: Offer) => ({
  ...toApiRow(row, STAMPS),
  value_offer: trimDecimal(row.valueOffer),
  from: dateToString(row.from),
  to: dateToString(row.to),
});

export const presentDeal = (row: Deal) => ({
  ...toApiRow(row, ['expireAt']),
  price: trimDecimal(row.price),
  expire_at: dbDateTime(row.expireAt),
});

/** Pivot of a belongs-to-many relation. */
export const pivot = (values: Record<string, unknown>) => ({ pivot: values });
