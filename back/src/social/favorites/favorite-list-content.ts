import { toLaravelTimestamp } from '../../common/serialization/to-api-row';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';

/** A list row with what its card needs (see `presentList`). */
export interface ListRow {
  id: string;
  groupName: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * A favourite list as the new routes answer it: `name`, `units_count` (the units the public
 * search lists; a unit that became inactive stays in the list but is not shown or counted),
 * `cover_image` (stored path of the newest shown unit's photo, or null) and, when the request
 * named a unit, `has_unit`.
 */
export function presentList(
  list: ListRow,
  unitsCount: number,
  coverImage: string | null,
  hasUnit?: boolean,
) {
  return {
    id: list.id,
    name: list.groupName,
    units_count: unitsCount,
    cover_image: coverImage,
    ...(hasUnit === undefined ? {} : { has_unit: hasUnit }),
    created_at: toLaravelTimestamp(list.createdAt),
    updated_at: toLaravelTimestamp(list.updatedAt),
  };
}

/** The photo of a unit's card: `main-image`, else its first photo (oldest), else null. */
export function coverOf(
  mainImage: string | null,
  photos: (string | null)[],
): string | null {
  const main = mainImage?.trim();
  if (main) {
    return main;
  }
  return photos.find((url) => Boolean(url?.trim()))?.trim() ?? null;
}

/** A note as stored: trimmed, null when empty. */
export const noteOf = (value: string | null | undefined): string | null =>
  value?.trim() ? value.trim() : null;

/** 422 on `name`: the tenant already has a list with this name (case ignored). */
export const nameTaken = () =>
  new ValidationFailedException([
    {
      path: 'name',
      rule: 'favorite_list_name_taken',
      args: {},
      fallback: 'You already have a list with this name.',
    },
  ]);
