type Row = Record<string, unknown>;

/**
 * The row with the `name` (and `description`) of its translated lookup row (same id), when the
 * translation job has one for the locale; otherwise the row as stored.
 */
export function withTranslatedNames<T extends Row>(
  row: T,
  translated: Row[] | null,
): T {
  const match = translated?.find((item) => item.id === row.id);
  if (!match) {
    return row;
  }
  return {
    ...row,
    name: match.name ?? row.name,
    ...('description' in row && {
      description: match.description ?? row.description,
    }),
  };
}

/**
 * The translated rows, plus the stored rows they do not have yet (added after the translation job
 * last ran), so a lookup row never disappears from an answer.
 */
export function withMissingRows(
  translated: Row[] | null,
  stored: Row[],
): Row[] {
  if (!translated) {
    return stored;
  }
  const known = new Set(translated.map((row) => row.id));
  return [...translated, ...stored.filter((row) => !known.has(row.id))];
}
