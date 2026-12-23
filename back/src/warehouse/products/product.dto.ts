import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  IsBooleanLike,
  IsNumeric,
} from '../../common/validation/laravel-rules';
import { Trimmed } from '../../common/validation/trimmed.decorator';

const TAX_TYPES = ['excluded', 'included'] as const;
const PRODUCT_TYPES = ['combined', 'product'] as const;
const PRICE_TYPES = ['product', 'unit'] as const;

/** Laravel `required_if:<field>,<value>`: required only for that value, validated when sent. */
const requiredIf = (field: string, matches: (value: unknown) => boolean) =>
  ValidateIf(
    (object: Record<string, unknown>, value: unknown) =>
      value !== undefined || matches(object[field]),
  );

const isTrue = (value: unknown) =>
  [true, 'true', 1, '1'].includes(value as never);

/** `units.*` of ProductRequest: the product price in another unit of measure. */
export class UnitPriceDto {
  @IsNotEmpty()
  @IsIn(PRICE_TYPES)
  price_type: (typeof PRICE_TYPES)[number];

  @IsNotEmpty()
  @IsBooleanLike()
  selling_price_tax: boolean;

  @IsNotEmpty()
  @IsNumeric()
  selling_price: number;

  @IsNotEmpty()
  @IsUUID()
  main_unit_id: string;

  @IsNotEmpty()
  @IsUUID()
  product_unit_id: string;

  @IsNotEmpty()
  @IsNumeric()
  purchase_price: number;

  @IsNotEmpty()
  @IsBooleanLike()
  purchase_price_tax: boolean;
}

/** `product_combined.*`: one component of a combined product. */
export class CombinedItemDto {
  @IsNotEmpty()
  @IsUUID()
  sub_product_id: string;

  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  count: number;
}

/** ProductRequest, store. The optional `image` file is read separately. */
export class ProductDto {
  @IsNotEmpty()
  @IsUUID()
  account_tree_id: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  details: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  code: string;

  @requiredIf('product_type', (type) => type === 'product')
  @IsNotEmpty()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  purchase_price?: number;

  @IsOptional()
  @IsBooleanLike()
  for_sale?: boolean;

  @requiredIf('for_sale', isTrue)
  @IsNotEmpty()
  @IsNumeric()
  @Type(() => Number)
  selling_price?: number;

  @IsNotEmpty()
  @IsUUID()
  tax_id: string;

  @IsOptional()
  @IsBooleanLike()
  is_external?: boolean;

  @requiredIf('product_type', (type) => type === 'product')
  @IsNotEmpty()
  @IsUUID()
  purchase_unit_id?: string;

  @requiredIf('is_general_discount', isTrue)
  @IsNotEmpty()
  @IsNumeric()
  @Type(() => Number)
  @Max(100)
  @Min(0)
  general_discount?: number;

  @IsOptional()
  @IsBooleanLike()
  is_general_discount?: boolean;

  @IsOptional()
  @IsBooleanLike()
  is_similar?: boolean;

  // The old rule was `required`, which made the first product of a user impossible to create.
  @IsOptional()
  @IsUUID()
  similar_product_id?: string;

  @IsNotEmpty()
  @IsUUID()
  product_unit_id: string;

  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  alert_quantity: number;

  @IsNotEmpty()
  @IsIn(TAX_TYPES)
  tax_type: (typeof TAX_TYPES)[number];

  @IsNotEmpty()
  @IsUUID()
  product_brand_id: string;

  @IsNotEmpty()
  @IsUUID()
  product_category_id: string;

  @IsNotEmpty()
  @IsUUID()
  ware_house_id: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UnitPriceDto)
  units?: UnitPriceDto[];

  @IsNotEmpty()
  @IsIn(PRODUCT_TYPES)
  product_type: (typeof PRODUCT_TYPES)[number];

  @requiredIf('product_type', (type) => type === 'combined')
  @IsNotEmpty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CombinedItemDto)
  product_combined?: CombinedItemDto[];
}

/**
 * ProductRequest, update: nearly every field is nullable, `product_type` stays required. New
 * (optional, additive): `selling_price`, `tax_id` and `account_tree_id`, checked like the store.
 */
export class ProductUpdateDto {
  @IsOptional()
  @IsUUID()
  account_tree_id?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  details?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  code?: string;

  @IsOptional()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  purchase_price?: number;

  @IsOptional()
  @IsBooleanLike()
  for_sale?: boolean;

  @IsOptional()
  @IsNumeric()
  @Type(() => Number)
  selling_price?: number;

  @IsOptional()
  @IsUUID()
  tax_id?: string;

  @IsOptional()
  @IsUUID()
  purchase_unit_id?: string;

  @IsOptional()
  @IsUUID()
  product_unit_id?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  alert_quantity?: number;

  @IsOptional()
  @IsIn(TAX_TYPES)
  tax_type?: (typeof TAX_TYPES)[number];

  @IsOptional()
  @IsUUID()
  product_brand_id?: string;

  @IsOptional()
  @IsUUID()
  product_category_id?: string;

  @IsOptional()
  @IsUUID()
  ware_house_id?: string;

  @IsNotEmpty()
  @IsIn(PRODUCT_TYPES)
  product_type: (typeof PRODUCT_TYPES)[number];

  /**
   * Components of a combined product (additive): when sent they replace the product's current
   * components. Omit the field to keep the stored components (old clients keep working).
   */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CombinedItemDto)
  product_combined?: CombinedItemDto[];
}
