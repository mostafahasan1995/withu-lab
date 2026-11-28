import { IsInt, IsNotEmpty, IsString } from 'class-validator';
import { LaravelBoolean, ToNumber } from '../../catalog/common/dto-helpers';
import { Sometimes } from '../../common/validation/sometimes.decorator';

/**
 * `TermsConditionsUserRequest` [V400]. `insurance_value` and `number_cancellation_days_value`
 * are also required when their switch changes; the service checks that.
 */
export class TermsDto {
  @IsNotEmpty() @LaravelBoolean() insurance: boolean;

  @Sometimes() @ToNumber() @IsInt() insurance_value?: number;

  @IsNotEmpty() conditions: string;

  @IsNotEmpty() @IsString() cancellation_policy: string;

  @IsNotEmpty() @LaravelBoolean() number_cancellation_days: boolean;

  @Sometimes()
  @ToNumber()
  @IsInt()
  number_cancellation_days_value?: number;
}
