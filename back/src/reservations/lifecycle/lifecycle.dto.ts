import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { LaravelBoolean } from '../../catalog/common/dto-helpers';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import {
  PaymentLineDto,
  RETURN_URL_OPTIONS,
} from '../booking/add-reservation.dto';

/** `CancellationRequest` [V400]; the reservation and the kind of cancellation come from the path. */
export class CancellationDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PaymentLineDto)
  payment_methods?: PaymentLineDto[] | null;

  @IsOptional() @IsString() reason?: string | null;
}

/** `CompleteReservationRequest` [V400]: false pays the deposit, true pays the full price. */
export class CompleteReservationDto {
  @IsNotEmpty() @LaravelBoolean() received_amount_tenant: boolean;

  /** Like `AddReservationDto.return_url`: the page the provider sends the tenant back to. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @IsUrl(RETURN_URL_OPTIONS)
  return_url?: string;
}

/** `BookingGiftRequest` [V400]. */
export class BookingGiftDto {
  @IsNotEmpty() @IsString() id: string;

  @Sometimes() @IsString() username?: string;

  @Sometimes() @IsString() company_name?: string;

  @IsNotEmpty() @IsString() phone: string;

  @IsNotEmpty() @IsString() identity_residence: string;
}

/** `HandleCancellationRequest` [V400]. */
export class HandleCancellationDto {
  @IsNotEmpty() @IsString() id: string;

  @IsNotEmpty() @IsString() @IsIn(['accepted', 'rejected']) status:
    'accepted' | 'rejected';
}

/**
 * The lessor edits a booking: new dates (`Y-m-d` for days, `Y-m-d H:i:s` for hours, like the
 * quote; `to` is the check-out) and/or its note (empty text removes it). Absent fields stay.
 */
export class UpdateReservationDto {
  @IsOptional() @IsString() @MaxLength(19) from?: string;

  @IsOptional() @IsString() @MaxLength(19) to?: string;

  @IsOptional() @IsString() @MaxLength(5000) note?: string | null;
}
