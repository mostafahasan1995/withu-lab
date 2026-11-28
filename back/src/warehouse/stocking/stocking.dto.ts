import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsDefined,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  IsBooleanLike,
  IsNumeric,
} from '../../common/validation/laravel-rules';

/** `products.*` of StockingRequest. Difference and price are set by the service. */
export class CountedProductDto {
  @IsNotEmpty()
  @IsUUID()
  product_id: string;

  @IsNotEmpty()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  current_quantity: number;

  @IsNotEmpty()
  @IsNumeric()
  @Type(() => Number)
  @Min(0)
  actual_quantity: number;
}

/** StockingRequest. The `file` image is read separately. */
export class StockingDto {
  @IsNotEmpty()
  @IsString()
  ware_house_id: string;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsNotEmpty()
  @IsString()
  revenue_excess_quantities: string;

  @IsNotEmpty()
  @IsString()
  cost_missing_quantities: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @IsDefined()
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CountedProductDto)
  products: CountedProductDto[];

  @IsOptional()
  @IsBooleanLike()
  is_draft?: boolean;
}
