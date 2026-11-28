import {
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { ToNumber } from '../../catalog/common/dto-helpers';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { IsDateSameOrAfter } from '../../common/validation/laravel-rules';
import { Check, IsDateOnOrBefore } from '../common/dto';

const percentInRange = (value: unknown, o: Record<string, unknown>) =>
  o.type_coupon !== 'percent' ||
  (typeof value === 'number' && value >= 0 && value <= 100);
const percentIsInteger = (value: unknown, o: Record<string, unknown>) =>
  o.type_coupon !== 'percent' || Number.isInteger(value);
const eitherPresent = (o: Record<string, unknown>) =>
  o.type_coupon !== undefined || o.value_coupon !== undefined;

/** `StoreCouponRequest` [V400]. */
export class StoreCouponDto {
  @IsString() @IsNotEmpty() @MaxLength(255) name: string;

  @IsString() @IsNotEmpty() @MaxLength(255) code: string;

  @ToNumber() @IsInt() @Min(0) num_usage: number;

  @Sometimes() @IsIn(['active', 'inactive']) status?: 'active' | 'inactive';

  @IsIn(['fixed', 'percent']) type_coupon: 'fixed' | 'percent';

  @IsDateString() @IsDateOnOrBefore('to') from: string;

  @IsDateString() @IsDateSameOrAfter('from') to: string;

  @ToNumber()
  @IsNumber()
  @Min(0)
  @Check(percentInRange, 'The percent coupon value must be between 0 and 100.')
  value_coupon: number;
}

/** `UpdateCouponRequest` [V400]: every field is optional; type and value go together. */
export class UpdateCouponDto {
  @Sometimes() @IsString() @IsNotEmpty() @MaxLength(255) name?: string;

  @Sometimes() @ToNumber() @IsInt() @Min(0) num_usage?: number;

  @Sometimes() @IsIn(['active', 'inactive']) status?: 'active' | 'inactive';

  @ValidateIf(eitherPresent)
  @IsNotEmpty()
  @IsIn(['fixed', 'percent'])
  type_coupon?: 'fixed' | 'percent';

  @Sometimes() @IsDateString() @IsDateOnOrBefore('to') from?: string;

  @Sometimes() @IsDateString() @IsDateSameOrAfter('from') to?: string;

  @ValidateIf(eitherPresent)
  @IsNotEmpty()
  @ToNumber()
  @IsNumber()
  @Min(0)
  @Check(percentInRange, 'The percent coupon value must be between 0 and 100.')
  @Check(percentIsInteger, 'The percent coupon value must be an integer.')
  value_coupon?: number;
}

/** `checkAvailableCouponsRequest` [V400]. */
export class CheckCouponDto {
  @IsString() @IsNotEmpty() user_id: string;

  @IsNotEmpty() @IsString() code_coupon: string;
}

/** Body of `deleteCoupons` and `deleteOffers`: no request class, the ids are read as is. */
export class DeleteIdsDto {
  @IsOptional() ids?: unknown;
}
