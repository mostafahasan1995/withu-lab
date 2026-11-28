import { IsIn, IsNotEmpty, IsString } from 'class-validator';
import { Trimmed } from '../../../common/validation/trimmed.decorator';
import {
  IsDateValue,
  IsNumeric,
  NumericMin,
  IsUuidValue,
  Nullable,
} from '../../common/validators';
import { EASY_JOURNAL_TYPES } from '../easy-journal-types';
import type { EasyJournalType } from '../easy-journal-types';

/** Old `JournalsEasyRequest` (the owner, year, month and day are derived on the server). */
export class JournalsEasyDto {
  @Trimmed()
  @IsNotEmpty()
  @IsDateValue()
  date: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @IsUuidValue()
  from_account: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @IsUuidValue()
  to_account: string;

  @Trimmed()
  @IsNotEmpty()
  @IsIn([...EASY_JOURNAL_TYPES])
  type: EasyJournalType;

  @IsNotEmpty()
  @IsNumeric()
  @NumericMin(0)
  amount: string | number;

  @Nullable()
  @IsString()
  description?: string | null;
}
