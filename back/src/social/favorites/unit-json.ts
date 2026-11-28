import { toApiRow } from '../../common/serialization/to-api-row';
import type { Unit } from '../../generated/prisma/client';
import { TIMESTAMPS } from '../social-support';

const timeOfDay = (value: Date | null) =>
  value ? value.toISOString().slice(11, 19) : null;

/**
 * The old `Unit` model as JSON: snake_case columns, the `main-image` column name,
 * times as `H:i:s`, timestamps hidden.
 */
export function unitJson(unit: Unit): Record<string, unknown> {
  const row = toApiRow(unit, TIMESTAMPS);
  const { main_image: mainImage, ...rest } = row;
  return {
    ...rest,
    'main-image': mainImage,
    access_time: timeOfDay(unit.accessTime),
    leaving_time: timeOfDay(unit.leavingTime),
  };
}
