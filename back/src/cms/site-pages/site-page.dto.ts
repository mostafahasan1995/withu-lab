import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { Trimmed } from '../../common/validation/trimmed.decorator';

/** `#RRGGBB`, the value of an `<input type="color">`. */
export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
/** Digits with an optional leading `+`, spaces, dashes and brackets (e.g. `+966 55 123 4567`). */
export const PHONE_TEXT = /^\+?[0-9][0-9\s()-]{3,28}$/;

/**
 * Optional text that can be cleared: the rules run only for a non-empty value; `null` or `''`
 * empties the column, a missing field leaves it as it is.
 */
const Clearable = () =>
  ValidateIf(
    (_object, value) => value !== undefined && value !== null && value !== '',
  );

/**
 * `PUT admin/settings/site-page/{key}`: the hero of any page, and the contact details (the
 * contact page shows them). Every field is optional; only the fields sent change.
 */
export class UpdateSitePageDto {
  @Clearable()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  hero_title?: string | null;

  @Clearable()
  @Trimmed()
  @IsString()
  @MaxLength(1000)
  hero_description?: string | null;

  @Clearable()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  hero_badge?: string | null;

  @Sometimes()
  @Trimmed()
  @IsString()
  @Matches(HEX_COLOR)
  hero_color_from?: string;

  @Sometimes()
  @Trimmed()
  @IsString()
  @Matches(HEX_COLOR)
  hero_color_to?: string;

  @Clearable()
  @Trimmed()
  @IsEmail()
  @MaxLength(255)
  email?: string | null;

  @Clearable()
  @Trimmed()
  @IsString()
  @Matches(PHONE_TEXT)
  phone?: string | null;

  @Clearable()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  working_hours?: string | null;
}

/** `POST admin/settings/site-page/{key}/items`: a new clause, added at the end. */
export class AddSitePageItemDto {
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  title: string;

  @Clearable()
  @Trimmed()
  @IsString()
  @MaxLength(5000)
  description?: string | null;
}

/** `PUT admin/settings/site-page/{key}/items/{id}`: only the fields sent change. */
export class UpdateSitePageItemDto {
  @Sometimes()
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  title?: string;

  @Clearable()
  @Trimmed()
  @IsString()
  @MaxLength(5000)
  description?: string | null;
}

/** `PUT admin/settings/site-page/{key}/items/reorder`: every item id of the page, in the new order. */
export class ReorderSitePageItemsDto {
  @IsNotEmpty()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  ids: string[];
}
