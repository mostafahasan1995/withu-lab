import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  IsBooleanLike,
  IsNumeric,
  IsTimeOfDay,
} from '../../common/validation/laravel-rules';
import { Trimmed } from '../../common/validation/trimmed.decorator';

export const WEEK_DAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

/**
 * `AddRequest` and `UpdateRequest` of the old employee routes (the rules are the same).
 * Optional fields may also be sent as `null` to empty them (the web edit dialog does).
 */
export class EmployeeDto {
  @IsOptional()
  @Trimmed()
  @IsString()
  employee_name?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  first_name?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  last_name?: string;

  @IsOptional()
  @IsDateString()
  birth_date?: string;

  @IsOptional()
  @IsIn(['male', 'female'])
  gender?: 'male' | 'female';

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  nationality?: string;

  @IsOptional()
  @IsUUID()
  employee_type_id?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  job_title?: string;

  /** National ID number. */
  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  ide?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(20)
  mobile_number?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  bank_name?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  account_number?: string;

  @IsOptional()
  @IsTimeOfDay()
  shift_start?: string;

  @IsOptional()
  @IsTimeOfDay()
  shift_end?: string;

  @IsOptional()
  @IsTimeOfDay()
  overtime_start?: string;

  @IsOptional()
  @IsTimeOfDay()
  overtime_end?: string;

  @IsOptional()
  @IsArray()
  @IsIn(WEEK_DAYS, { each: true })
  holidays?: string[];

  @IsOptional()
  @IsNumeric()
  @Min(0)
  @Type(() => Number)
  salary?: number;

  @IsOptional()
  @IsNumeric()
  @Min(0)
  @Type(() => Number)
  housing_allowance?: number;

  @IsOptional()
  @IsNumeric()
  @Min(0)
  @Type(() => Number)
  transportation_allowance?: number;

  @IsOptional()
  @IsNumeric()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  ratio?: number;

  @IsOptional()
  @IsNumeric()
  @Min(0)
  @Type(() => Number)
  profit_commission?: number;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  social_welfare?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  calculation_method?: string;

  @IsOptional()
  @IsUUID()
  manager_id?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissionsId?: string[];

  /**
   * New, optional ("هل لديه لوحة تحكم؟" of the web dialog): `false` removes the employee's
   * dashboard login (name, password and permissions). Without it nothing changes.
   */
  @IsOptional()
  @IsBooleanLike()
  dashboard?: boolean | string | number;
}
