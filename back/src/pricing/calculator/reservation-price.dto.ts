import {
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { LaravelBoolean, ToNumber } from '../../catalog/common/dto-helpers';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { EmptyToNull } from '../common/dto';

/**
 * `ReservationPriceRequest`. The date formats depend on `status` and are checked in
 * `PriceCalculator` (class-validator cannot switch the format per object).
 */
export class ReservationPriceDto {
  @IsNotEmpty() @IsIn(['with_u', 'reception']) reservation_source:
    'with_u' | 'reception';

  @IsNotEmpty() @IsString() @IsIn(['hour', 'day']) status: 'hour' | 'day';

  @IsArray() @IsNotEmpty() @IsString({ each: true }) unit_ids: string[];

  @Sometimes()
  @IsArray()
  @IsString({ each: true })
  additional_services?: string[];

  @EmptyToNull() @IsOptional() @IsString() code_coupon?: string | null;

  @IsNotEmpty() @IsString() from: string;

  @IsNotEmpty() @IsString() to: string;

  @EmptyToNull()
  @IsOptional()
  @IsIn(['percent', 'fixed'])
  rent_discount_type?: 'percent' | 'fixed' | null;

  @EmptyToNull()
  @IsOptional()
  @ToNumber()
  @IsNumber()
  @Min(0)
  rent_discount_value?: number | null;

  @Sometimes() @LaravelBoolean() tax_rate?: boolean;

  @EmptyToNull()
  @IsOptional()
  @ToNumber()
  @IsNumber()
  @Min(0)
  insurance?: number | null;

  @Sometimes() @ToNumber() @IsInt() @Min(0) escorts?: number;

  @Sometimes() @ToNumber() @IsInt() @Min(0) escorts_child?: number;
}

/** `BookingDatesRequest`: only the unit ids are used by the route. */
export class BookingDatesDto {
  @IsOptional() @IsArray() @IsString({ each: true }) units_id?: string[];

  @IsOptional() start_date?: string;

  @IsOptional() end_date?: string;
}
