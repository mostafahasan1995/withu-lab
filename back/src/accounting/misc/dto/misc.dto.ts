import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Trimmed } from '../../../common/validation/trimmed.decorator';
import {
  IsDateValue,
  IsExistingId,
  IsLaravelBoolean,
  IsNumeric,
  NumericMin,
  Nullable,
  Sometimes,
} from '../../common/validators';

/** Item of a non-cash pledge (old `data_pledge.*`). */
export class PledgeItemDto {
  @Nullable()
  @IsString()
  description?: string | null;

  @Nullable()
  @IsString()
  address?: string | null;

  @Nullable()
  @Type(() => Number)
  @IsInt()
  quantity?: number | null;

  @Nullable()
  @IsString()
  notes?: string | null;
}

/** Old `PledgeRequest`. */
export class PledgeDto {
  @Sometimes()
  @IsString()
  @MaxLength(255)
  employee_name?: string;

  @Sometimes()
  @IsString()
  @MaxLength(255)
  job_title?: string;

  @Sometimes()
  @IsDateValue()
  date?: string;

  @Sometimes()
  @IsString()
  @MaxLength(255)
  receive_place?: string;

  @Sometimes()
  @IsNumeric()
  @NumericMin(0)
  amount?: string | number;

  @Nullable()
  @IsLaravelBoolean()
  cash_pledge?: boolean | null;

  @Sometimes()
  @IsLaravelBoolean()
  is_hr?: boolean;

  /** Required when `is_hr` is true. */
  @ValidateIf(
    (dto: PledgeDto) => dto.is_hr === true || dto.employee_id !== undefined,
  )
  @IsNotEmpty()
  @IsExistingId()
  employee_id?: string;

  @Sometimes()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PledgeItemDto)
  data_pledge?: PledgeItemDto[];
}

/** Old `FixedAssetsCategoryRequest` (POST and PUT have the same fields). */
export class FixedAssetsCategoryDto {
  @IsNotEmpty()
  ar_name: string;

  @IsNotEmpty()
  en_name: string;

  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  account_tree_id: string;
}

/** Old `FixedAssetRequest` for POST. */
export class AddFixedAssetDto {
  @IsNotEmpty()
  ar_name: string;

  @IsNotEmpty()
  en_name: string;

  @IsNotEmpty()
  @IsNumeric()
  @NumericMin(0)
  value: string | number;

  @IsNotEmpty()
  description: string;

  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  fixed_assets_category_id: string;

  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  unit_id: string;

  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  tax_id: string;
}

/** Old `FixedAssetRequest` for PUT: everything is optional. */
export class UpdateFixedAssetDto {
  @Sometimes()
  ar_name?: string;

  @Sometimes()
  en_name?: string;

  @Sometimes()
  @IsNumeric()
  @NumericMin(0)
  value?: string | number;

  @Sometimes()
  description?: string;

  @Sometimes()
  @IsExistingId()
  fixed_assets_category_id?: string;

  @Sometimes()
  @IsExistingId()
  unit_id?: string;
}

/** Old `GeneralSettingsRequest` (the signature image comes with the multipart body). */
export class GeneralSettingsDto {
  @Nullable()
  @IsString()
  @MaxLength(255)
  accounting_manager?: string | null;

  @Nullable()
  @IsString()
  document_header_footer_color?: string | null;
}

/** One entry of `payment_account` (old `PaymentAccountSettingsRequest`). */
export class PaymentAccountEntryDto {
  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  id: string;

  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  account_id: string;
}

export class PaymentAccountSettingsDto {
  @Sometimes()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PaymentAccountEntryDto)
  payment_account?: PaymentAccountEntryDto[];
}

/** Old `CostCenterRequest` for POST. */
export class AddCostCenterDto {
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  name: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  code: string;
}

/** Old `CostCenterRequest` for PUT. */
export class UpdateCostCenterDto {
  @Sometimes()
  @IsString()
  name?: string;

  @Sometimes()
  @IsString()
  code?: string;
}
