import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ToNumber } from '../../catalog/common/dto-helpers';
import { Sometimes } from '../../common/validation/sometimes.decorator';

/** A client's page the payment provider sends the payer back to (`http(s)://…`). */
export const RETURN_URL_OPTIONS = {
  protocols: ['http', 'https'],
  require_protocol: true,
  require_tld: false,
};

/** One way the lessor took money at the reception desk. */
export class PaymentLineDto {
  @IsNotEmpty() @IsString() id: string;

  @IsOptional() @IsString() bank_id?: string | null;

  @Sometimes() @ToNumber() @IsNumber() @Min(0) amount?: number;
}

/**
 * `AddReservation` [V400]. The quote is in the price snapshot; the rules that depend on it
 * (source, units, payments) are checked by `BookingRequestChecks`.
 */
export class AddReservationDto {
  @IsNotEmpty() @IsString() reservationPrice_id: string;

  @Sometimes() @IsString() user_ordinary_id?: string;

  @IsNotEmpty() @ToNumber() @IsInt() @Min(0) escorts: number;

  @IsNotEmpty() @ToNumber() @IsInt() @Min(0) escorts_child: number;

  @Sometimes() @ToNumber() @IsInt() received_amount_tenant?: number;

  @IsOptional() @IsString() note?: string | null;

  @IsOptional() @IsString() contract?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PaymentLineDto)
  payment_method?: PaymentLineDto[];

  /**
   * Where the provider sends the tenant back after an online payment (the web result page); the
   * backend adds `reservation_id` and `payment_id` to its query. Optional (old clients send none).
   */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @IsUrl(RETURN_URL_OPTIONS)
  return_url?: string;
}
