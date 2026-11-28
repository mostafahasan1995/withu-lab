import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { ToNumber } from '../../catalog/common/dto-helpers';
import { EmptyToNull } from '../../pricing/common/dto';

/** `PaymentsDueToLessorRequest` [V400] (multipart: the proof `image` is optional). */
export class PaymentsDueToLessorDto {
  @IsUUID() user_id: string;

  @EmptyToNull() @IsOptional() @IsUUID() payment_method_id?: string | null;

  @EmptyToNull()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string | null;

  @EmptyToNull()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  destination?: string | null;

  @EmptyToNull() @IsOptional() @IsString() phone?: string | null;

  @EmptyToNull() @IsOptional() @IsDateString() date?: string | null;

  @ToNumber() @IsNumber() @Min(0) amount_paid: number;

  @ToNumber() @IsNumber() @Min(0) remaining_balance: number;

  @IsNotEmpty() reference_num: string;
}
