import { Type } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';
import { IsNumeric } from '../../common/validation/laravel-rules';
import { Sometimes } from '../../common/validation/sometimes.decorator';

/** SocialInsurancePlanRequest, store. */
export class InsurancePlanDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;

  @IsNotEmpty()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  employee_share: number;

  @IsNotEmpty()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  company_share: number;

  @IsNotEmpty()
  @IsString()
  account_tree_deductions: string;

  @IsNotEmpty()
  @IsString()
  account_tree_expenses: string;
}

/** SocialInsurancePlanRequest, update: every field is `sometimes`. */
export class InsurancePlanUpdateDto {
  @Sometimes()
  @IsString()
  @MaxLength(255)
  name?: string;

  @Sometimes()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  employee_share?: number;

  @Sometimes()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  company_share?: number;

  @Sometimes()
  @IsString()
  account_tree_deductions?: string;

  @Sometimes()
  @IsString()
  account_tree_expenses?: string;
}
