import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { IsBooleanLike } from '../../common/validation/laravel-rules';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { Trimmed } from '../../common/validation/trimmed.decorator';

/** addProductCategoryRequest. */
export class AddCategoryDto {
  @Trimmed()
  @IsNotEmpty()
  name: string;
}

/** updateProductCategoryRequest: `name` is `sometimes`. */
export class UpdateCategoryDto {
  @Sometimes()
  @Trimmed()
  name?: string;
}

/** ProductUnitRequest (store and update: both fields required). */
export class UnitDto {
  @Trimmed()
  @IsNotEmpty()
  name: string;

  @Trimmed()
  @IsNotEmpty()
  symbol: string;
}

/** ProductBrandRequest, store. The optional `image` file is read separately. */
export class BrandDto {
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  description: string;
}

/** ProductBrandRequest, update: all fields nullable. */
export class BrandUpdateDto {
  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  description?: string;

  /** `1` / `true`: removes the brand's image (ignored when a new `image` file is sent). */
  @IsOptional()
  @IsBooleanLike()
  remove_image?: boolean | number | string;
}

export const SUPPLIER_PAYMENT_METHODS = ['cache', 'delivery'] as const;

/** SupplierRequest, store. Phone is normalised to `9665...` by the service. */
export class SupplierDto {
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  company_name: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  phone: string;

  @Trimmed()
  @IsNotEmpty()
  @IsEmail()
  email: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  address: string;

  @IsNotEmpty()
  @IsIn(SUPPLIER_PAYMENT_METHODS)
  payment_method: (typeof SUPPLIER_PAYMENT_METHODS)[number];
}

/** SupplierRequest, update: only `name` is required. */
export class SupplierUpdateDto {
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  company_name?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  phone?: string;

  @IsOptional()
  @Trimmed()
  @IsEmail()
  email?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  address?: string;

  @IsOptional()
  @IsIn(SUPPLIER_PAYMENT_METHODS)
  payment_method?: (typeof SUPPLIER_PAYMENT_METHODS)[number];
}

/** WareHouseRequest, store. */
export class WarehouseDto {
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  phone: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  country: string;

  @IsNotEmpty()
  @IsUUID()
  city_id: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  street: string;

  @Trimmed()
  @IsNotEmpty()
  @IsEmail()
  email: string;
}

/** WareHouseRequest, update: every field is nullable. */
export class WarehouseUpdateDto {
  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  phone?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(100)
  country?: string;

  @IsOptional()
  @IsUUID()
  city_id?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  street?: string;

  @IsOptional()
  @Trimmed()
  @IsEmail()
  email?: string;
}
