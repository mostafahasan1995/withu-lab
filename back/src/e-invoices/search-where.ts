/**
 * `where` of a list's text search: `#<number>` is the readable number itself (`unique_id`,
 * whole value); any other text is a part of one of `fields` (case-insensitive). Empty: no filter.
 */
export function searchWhere<F extends string>(
  search: string | undefined,
  fields: readonly F[],
): { OR?: Record<string, unknown>[] } {
  const text = search?.trim() ?? '';
  if (!text) return {};
  if (text.startsWith('#')) {
    const number = text.slice(1).trim();
    return number
      ? { OR: [{ uniqueId: { equals: number, mode: 'insensitive' } }] }
      : {};
  }
  return {
    OR: [...fields, 'uniqueId' as const].map((field) => ({
      [field]: { contains: text, mode: 'insensitive' },
    })),
  };
}
