import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { IsNumeric } from '../../common/validation/laravel-rules';
import { Sometimes } from '../../common/validation/sometimes.decorator';

export const REWARD_TYPES = ['commission', 'awarding', 'others'] as const;
export const DISCOUNT_TYPES = [
  'violation_system',
  'advance_payment',
  'other_payments',
  'others',
] as const;

/** EmployeeRewardRequest (store and update have the same rules). */
export class RewardDto {
  @IsNotEmpty()
  @IsDateString()
  date: string;

  @IsNotEmpty()
  @IsIn(REWARD_TYPES)
  type: (typeof REWARD_TYPES)[number];

  @IsNotEmpty()
  @IsString()
  employee_id: string;

  @IsNotEmpty()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  value: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;
}

/** EmployeeDiscountRequest, store. */
export class DiscountDto {
  @IsNotEmpty()
  @IsDateString()
  date: string;

  @IsNotEmpty()
  @IsIn(DISCOUNT_TYPES)
  type: (typeof DISCOUNT_TYPES)[number];

  @IsNotEmpty()
  @IsString()
  employee_id: string;

  @IsNotEmpty()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  value: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;
}

/** EmployeeDiscountRequest, update: every field is `sometimes`. */
export class DiscountUpdateDto {
  @Sometimes()
  @IsDateString()
  date?: string;

  @Sometimes()
  @IsIn(DISCOUNT_TYPES)
  type?: (typeof DISCOUNT_TYPES)[number];

  @Sometimes()
  @IsString()
  employee_id?: string;

  @Sometimes()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  value?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;
}
