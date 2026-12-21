import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trimmed } from '../../common/validation/trimmed.decorator';

/** Owner decisions of design A08: a list name has up to 50 characters, a note up to 200. */
export const FAVORITE_LIMITS = { name: 50, note: 200 } as const;

/** `PUT ordinaries/favorite-lists/:id` (style 422): the new name. */
export class FavoriteListNameDto {
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(FAVORITE_LIMITS.name)
  name: string;
}

/**
 * `POST ordinaries/favorite-lists` (style 422): the name, and optionally the unit to put in the
 * new list (the heart of a stay when the user has no list yet).
 */
export class CreateFavoriteListDto extends FavoriteListNameDto {
  @IsOptional()
  @IsString()
  unit_id?: string | null;
}

/** `POST ordinaries/favorite-lists/:id/units` (style 422). */
export class FavoriteListUnitDto {
  @IsNotEmpty()
  @IsString()
  unit_id: string;
}

/** `PUT ordinaries/favorite-lists/:id/units/:unitId` (style 422): empty or missing clears it. */
export class FavoriteNoteDto {
  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(FAVORITE_LIMITS.note)
  note?: string | null;
}
