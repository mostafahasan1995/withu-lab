import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import {
  IsExistingId,
  Nullable,
  Sometimes,
} from '../../accounting/common/validators';

/**
 * IBAN format only (no checksum, no bank lookup): two letters, two check digits, then 11 to 30
 * letters or digits. Spaces are dropped and letters upper-cased before the check and the save.
 */
export const IBAN_FORMAT = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;

const normaliseIban = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/\s+/g, '').toUpperCase() : value,
  );

export class StoreBankAccountDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  bank_name: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  account_name: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  account_number: string;

  @normaliseIban()
  @IsNotEmpty()
  @IsString()
  @MaxLength(34)
  @Matches(IBAN_FORMAT)
  iban_number: string;

  @Nullable()
  @IsExistingId()
  account_tree_bank?: string | null;

  @Nullable()
  @IsExistingId()
  account_tree_network?: string | null;
}

/** Update: every field is optional; a sent `null` clears the nullable ones. */
export class UpdateBankAccountDto {
  @Nullable()
  @IsString()
  @MaxLength(255)
  bank_name?: string | null;

  @Nullable()
  @IsString()
  @MaxLength(255)
  account_name?: string | null;

  @Sometimes()
  @IsString()
  @MaxLength(255)
  account_number?: string;

  @normaliseIban()
  @Sometimes()
  @IsString()
  @MaxLength(34)
  @Matches(IBAN_FORMAT)
  iban_number?: string;

  @Nullable()
  @IsExistingId()
  account_tree_bank?: string | null;

  @Nullable()
  @IsExistingId()
  account_tree_network?: string | null;
}
