const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Guards uuid columns: a malformed id would make Postgres fail instead of finding nothing. */
export const isUuid = (value: string): boolean => UUID.test(value);
