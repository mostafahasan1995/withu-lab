import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import {
  IsExistingId,
  Nullable,
  Sometimes,
} from '../../accounting/common/validators';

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

  @IsNotEmpty()
  @IsString()
  @MaxLength(34)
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

  @Sometimes()
  @IsString()
  @MaxLength(34)
  iban_number?: string;

  @Nullable()
  @IsExistingId()
  account_tree_bank?: string | null;

  @Nullable()
  @IsExistingId()
  account_tree_network?: string | null;
}
