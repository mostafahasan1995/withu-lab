import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  IsDateSameOrAfter,
  IsNumeric,
  IsTimeAfter,
  IsTimeOfDay,
} from '../../common/validation/laravel-rules';
import { Trimmed } from '../../common/validation/trimmed.decorator';

/** EmployeeAdvanceRequest. The phone is normalised to `9665...` by the service. */
export class AdvanceDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  employee_name: string;

  @IsNotEmpty()
  @IsString()
  employee_id: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  job_name: string;

  @IsNotEmpty()
  @Trimmed()
  @IsString()
  phone: string;

  @IsNotEmpty()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  advance_amount: number;

  @IsNotEmpty()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  discount_amount: number;

  @IsNotEmpty()
  @IsDateString()
  date: string;

  @IsNotEmpty()
  @IsDateString()
  start_date: string;

  @IsNotEmpty()
  @IsDateString()
  @IsDateSameOrAfter('start_date')
  end_date: string;
}

/** EmployeeAttendanceRequest. The location fields are only stored (see the report). */
export class AttendanceDto {
  @IsNotEmpty()
  @IsString()
  employee_id: string;

  @IsNotEmpty()
  @IsDateString()
  date: string;

  @IsNotEmpty()
  @IsTimeOfDay()
  entry_time: string;

  @IsNotEmpty()
  @Trimmed()
  @IsString()
  longitude_entry: string;

  @IsNotEmpty()
  @Trimmed()
  @IsString()
  latitude_entry: string;

  @IsNotEmpty()
  @IsTimeOfDay()
  @IsTimeAfter('entry_time')
  exit_time: string;

  @IsNotEmpty()
  @Trimmed()
  @IsString()
  longitude_exit: string;

  @IsNotEmpty()
  @Trimmed()
  @IsString()
  latitude_exit: string;
}

export const END_OF_SERVICE_REASONS = [
  'contract_ended',
  'resignation',
  'termination',
  'retirement',
] as const;

/** EndOfServiceBenefitsRequest. The amount is entered by the user: the old code has no formula. */
export class EndOfServiceDto {
  @IsNotEmpty()
  @IsIn(END_OF_SERVICE_REASONS)
  reason: (typeof END_OF_SERVICE_REASONS)[number];

  @IsNotEmpty()
  @IsDateString()
  date: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  note: string;

  @IsNotEmpty()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  amount: number;

  @IsNotEmpty()
  @IsString()
  employee_id: string;
}
