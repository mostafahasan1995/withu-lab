import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Trimmed } from '../../../common/validation/trimmed.decorator';
import {
  IsDateValue,
  IsNumeric,
  NumericMin,
  IsUuidValue,
  Nullable,
  Sometimes,
} from '../../common/validators';

export class JournalLineDto {
  @Trimmed()
  @IsNotEmpty()
  @IsUuidValue()
  account_tree_id: string;

  @IsNotEmpty()
  @IsNumeric()
  @NumericMin(0)
  debit: string | number;

  @IsNotEmpty()
  @IsNumeric()
  @NumericMin(0)
  credit: string | number;

  @Nullable()
  @IsString()
  @MaxLength(1000)
  comment?: string | null;

  /** One of the business' cost centers (new, optional). */
  @Nullable()
  @Trimmed()
  @IsUuidValue()
  cost_center_id?: string | null;
}

/** Old `StoreJournalRequest` (a `file` upload comes with the multipart body). */
export class StoreJournalDto {
  @Trimmed()
  @IsNotEmpty()
  @IsIn(['easy', 'manual'])
  type: 'easy' | 'manual';

  @Trimmed()
  @IsNotEmpty()
  @IsDateValue()
  date: string;

  @Nullable()
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @IsNotEmpty()
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => JournalLineDto)
  lines: JournalLineDto[];
}

/** Old `UpdateJournalRequest`: every key is optional. */
export class UpdateJournalDto {
  @Sometimes()
  @Trimmed()
  @IsDateValue()
  date?: string;

  @Nullable()
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @Sometimes()
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => JournalLineDto)
  lines?: JournalLineDto[];
}

/** Old `ShowJournalRequest`: `per_page` defaults to 50 (10 to 100). */
export class ShowJournalQuery {
  @Sometimes()
  @Type(() => Number)
  @Max(100)
  @Min(10)
  @IsInt()
  per_page?: number;

  @Sometimes()
  @IsIn(['manual', 'easy'])
  type?: 'manual' | 'easy';
}
