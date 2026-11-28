/** Pure helpers for account codes such as `01.02.03` (two digits per level). */

const pad2 = (value: number) => String(value).padStart(2, '0');

/** Code with the dots removed, as a number: how the old tree was ordered. */
export const codeSortKey = (code: string): bigint =>
  BigInt(code.replace(/\./g, '').replace(/\D/g, '') || '0');

/** Level by level numeric comparison (`01.10` after `01.02`). */
export function compareCodes(a: string, b: string): number {
  const left = a.split('.');
  const right = b.split('.');
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = Number(left[i] ?? 0) - Number(right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export const sortByCode = <T extends { code: string }>(
  items: readonly T[],
): T[] => [...items].sort((a, b) => compareCodes(a.code, b.code));

/** First free number from 1 in an ascending list, as the old generator did. */
function firstGap(numbers: number[]): number {
  let expected = 1;
  for (const value of [...numbers].sort((a, b) => a - b)) {
    if (value > expected) return expected;
    expected++;
  }
  return expected;
}

/** Next code for a new top-level account. */
export const nextRootCode = (codes: readonly string[]): string =>
  pad2(firstGap(codes.map((code) => parseInt(code, 10) || 0)));

/** Next code under `parentCode`, filling gaps first. */
export function nextChildCode(
  parentCode: string,
  childCodes: readonly string[],
): string {
  if (!childCodes.length) return `${parentCode}.01`;
  const last = childCodes.map((code) =>
    parseInt(code.split('.').pop() ?? '0', 10),
  );
  return `${parentCode}.${pad2(firstGap(last))}`;
}

/** Next free two-digit number (01 to 99) or null when all are used (import). */
export function nextFreeNumber(numbers: readonly number[]): string | null {
  for (let i = 1; i <= 99; i++) {
    if (!numbers.includes(i)) return pad2(i);
  }
  return null;
}

/** Whether `code` fits under the parent (`parentCode`, null for a root) and is not taken. */
export function isValidNewCode(
  code: string,
  parentCode: string | null,
  siblingCodes: readonly string[],
): boolean {
  if (siblingCodes.includes(code)) return false;
  if (parentCode === null) {
    const value = Number(code);
    return /^\d{2}$/.test(code) && value >= 1 && value <= 99;
  }
  const escaped = parentCode.replace(/\./g, '\\.');
  return new RegExp(`^${escaped}\\.(0[1-9]|[1-9][0-9])$`).test(code);
}

/** The old explanation shown when a code is refused. */
export function invalidCodeMessage(
  parentCode: string | null,
  usedCodes: readonly string[],
): string {
  const used = usedCodes.length
    ? ` The following codes are already in use: [${usedCodes.join(', ')}].`
    : ' No codes are currently in use.';
  return parentCode === null
    ? `The code is invalid. It must be between 01 and 99.${used}`
    : `The code is invalid. It must be between ${parentCode}.01 and ${parentCode}.99.${used}`;
}

/** Levels of a code that are two-digit numbers (import sets `position` from it). */
export const codeLevel = (code: string): number =>
  code.split('.').filter((part) => /^\d{2}$/.test(part)).length;
