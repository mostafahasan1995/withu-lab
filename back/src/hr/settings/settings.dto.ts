import { Type } from 'class-transformer';
import {
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  IsGreaterThanField,
  IsNumeric,
} from '../../common/validation/laravel-rules';

export class PayRuleDto {
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  from_minute: number;

  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @IsGreaterThanField('from_minute')
  to_minute: number;

  @IsNotEmpty()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  @Max(100)
  salary_percentage: number;

  @IsNotEmpty()
  @IsIn(['delay', 'extra'])
  type: 'delay' | 'extra';
}

/** SettingsHRRequest. The optional `image` (signature) file is read separately. */
export class SettingsHrDto {
  @IsDefined()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PayRuleDto)
  data: PayRuleDto[];

  @IsOptional()
  @IsString()
  hr_manager?: string;
}

/** SalarySettingsRequest: five account tree ids. */
export class SalarySettingsDto {
  @IsNotEmpty()
  @IsString()
  employee_dues_creditors: string;

  @IsNotEmpty()
  @IsString()
  salaries_direct_cost_expenses: string;

  @IsNotEmpty()
  @IsString()
  general_salaries_expenses: string;

  @IsNotEmpty()
  @IsString()
  bonus_expense_account: string;

  @IsNotEmpty()
  @IsString()
  revenue_account_deductions: string;
}
