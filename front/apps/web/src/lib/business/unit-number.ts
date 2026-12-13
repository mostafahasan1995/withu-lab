import { isRow } from "./map";

/**
 * The owner's own unit number (`num_unit`, e.g. "101" or "A-2"), unique within a property
 * (owner-approved, QA B1 + B8; the backend refuses a taken one too). The backend answers it as
 * a number when it is only digits.
 */
export function unitNumberText(value: unknown): string | null {
  const text =
    typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
  return text === "" ? null : text;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Whether another unit of the property (`data` of `GET /business/property/show/:id`, every unit)
 * already has `number`; `exceptUnitId` is the unit being edited.
 */
export function unitNumberTaken(
  property: unknown,
  number: string,
  exceptUnitId: string | null = null,
): boolean {
  const units = isRow(property) && Array.isArray(property.units) ? property.units : [];
  return units.some((unit) => {
    if (!isRow(unit) || unit.id === exceptUnitId) return false;
    const other = unitNumberText(unit.num_unit);
    return other !== null && same(other, number);
  });
}
