import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Trimmed } from '../../common/validation/trimmed.decorator';

/**
 * A Saudi mobile as the project takes it (src/common/phone/normalize-phone.ts): `05` + 8 digits,
 * `5` + 8 digits or `9665` + 8 digits, after spaces, dashes, brackets and a leading `+` are
 * dropped (`+966 55 123 4567` is fine). It is stored as `9665` + 8 digits.
 */
export const CONTACT_PHONE = /^(?:05|5|9665)\d{8}$/;

export const CONTACT_LIMITS = {
  name: 255,
  email: 255,
  message: 5000,
} as const;

/** The rules run only for a value; a missing, `null` or empty field is stored as null. */
const Optional = () =>
  ValidateIf(
    (_object, value) => value !== undefined && value !== null && value !== '',
  );

/** The phone without the characters people type between the digits. */
const PhoneDigits = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value.replace(/[\s()-]/g, '').replace(/^\+/, '')
      : value,
  );

/** `POST contact-us/messages` (public): the website's contact form. */
export class SendContactMessageDto {
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(CONTACT_LIMITS.name)
  name: string;

  @Optional()
  @Trimmed()
  @IsString()
  @IsEmail()
  @MaxLength(CONTACT_LIMITS.email)
  email?: string | null;

  @Optional()
  @PhoneDigits()
  @IsString()
  @Matches(CONTACT_PHONE)
  phone?: string | null;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(CONTACT_LIMITS.message)
  message: string;
}
