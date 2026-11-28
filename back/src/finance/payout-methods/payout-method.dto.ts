import { IsNotEmpty, IsOptional, IsString, ValidateIf } from 'class-validator';
import { EmptyToNull } from '../../pricing/common/dto';

/** `WayToReceiveMoneyRequest` [V400]. Existence and payment-method rules are checked in the service. */
export class PayoutMethodDto {
  @IsNotEmpty() @IsString() payment_method_id: string;

  @EmptyToNull() @IsOptional() @IsString() phone?: string | null;

  @EmptyToNull() @IsOptional() @IsString() bank_id?: string | null;

  @ValidateIf((dto: PayoutMethodDto) => !!dto.bank_id)
  @IsNotEmpty()
  @IsString()
  account_holder_name?: string;

  @ValidateIf((dto: PayoutMethodDto) => !!dto.bank_id)
  @IsNotEmpty()
  @IsString()
  num_account?: string;
}
