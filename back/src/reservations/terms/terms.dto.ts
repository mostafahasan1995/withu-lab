import { IsInt, IsNotEmpty, IsString, Max, Min } from 'class-validator';
import { LaravelBoolean, ToNumber } from '../../catalog/common/dto-helpers';
import { Sometimes } from '../../common/validation/sometimes.decorator';

/**
 * `TermsConditionsUserRequest` [V400]. `insurance_value` and `number_cancellation_days_value`
 * are also required when their switch changes; the service checks that. `conditions` and
 * `cancellation_policy` may be HTML (web dashboard editor): the service sanitizes them.
 * The value bounds are the column limits (decimal(12,2) and int).
 */
export class TermsDto {
  @IsNotEmpty() @LaravelBoolean() insurance: boolean;

  @Sometimes()
  @ToNumber()
  @IsInt()
  @Min(0)
  @Max(9_999_999_999)
  insurance_value?: number;

  @IsNotEmpty() @IsString() conditions: string;

  @IsNotEmpty() @IsString() cancellation_policy: string;

  @IsNotEmpty() @LaravelBoolean() number_cancellation_days: boolean;

  @Sometimes()
  @ToNumber()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  number_cancellation_days_value?: number;
}
