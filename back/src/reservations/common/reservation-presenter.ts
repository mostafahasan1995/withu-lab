import { trimDecimal } from '../../catalog/common/values';
import { toApiRow } from '../../common/serialization/to-api-row';
import type { Reservation } from '../../generated/prisma/client';
import { dbDateTime } from '../../infra/http/resource-format';

/** Columns the old model cast with `DecimalCast:2` (trailing zeros removed). */
const CASTS = [
  'rentDiscount',
  'rentDiscountAmount',
  'insurance',
  'lessorCommissionAmount',
  'tenantCommissionAmount',
  'stateTaxAmount',
  'stateTaxAmountFromWithU',
  'stateTaxAmountFromLessor',
  'totalPrice',
  'finalPrice',
  'receivedAmount',
  'remainingAmount',
] as const;

/** Old column names that keep a capital letter (`withU`), which a plain snake_case would lose. */
const MIXED_CASE = {
  stateTaxAmountFromWithUTenant: 'state_tax_amount_from_withU_tenant',
  stateTaxAmountFromWithULessor: 'state_tax_amount_from_withU_lessor',
  stateTaxAmountFromWithU: 'state_tax_amount_from_withU',
} as const;

/** `reservations` row as the old Eloquent model serialised it. */
export function presentReservation(row: Reservation): Record<string, unknown> {
  const hidden = [
    ...CASTS,
    ...Object.keys(MIXED_CASE),
    'from',
    'to',
    'giftedToUserOrdinaryId',
  ];
  const base = toApiRow(row, hidden);
  const out: Record<string, unknown> = {
    ...base,
    from: dbDateTime(row.from),
    to: dbDateTime(row.to),
    gifted_to_user_ordinary_id: row.giftedToUserOrdinaryId,
    state_tax_amount_from_withU_tenant:
      row.stateTaxAmountFromWithUTenant.toFixed(2),
    state_tax_amount_from_withU_lessor:
      row.stateTaxAmountFromWithULessor.toFixed(2),
  };
  for (const key of CASTS) {
    const name =
      key === 'stateTaxAmountFromWithU'
        ? MIXED_CASE[key]
        : key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
    out[name] = trimDecimal(row[key]);
  }
  return out;
}
