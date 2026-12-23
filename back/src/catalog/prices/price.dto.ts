import { Type } from 'class-transformer';
import {
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  Min,
  ValidateBy,
  ValidateNested,
  type ValidationOptions,
} from 'class-validator';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { Trimmed } from '../../common/validation/trimmed.decorator';
import { ToNumber } from '../common/dto-helpers';
import { IfFilled } from '../units/unit.dto';

/** Laravel `regex:/^\d+(\.\d{1,2})?$/` on the number's text (money with at most two decimals). */
export function IsMoneyText(options?: ValidationOptions) {
  return ValidateBy(
    {
      // Same constraint name as `@Matches()`, so the error maps to the `regex` rule.
      name: 'matches',
      validator: {
        validate: (value: unknown) => /^\d+(\.\d{1,2})?$/.test(String(value)),
        defaultMessage: () => '$property format is invalid',
      },
    },
    options,
  );
}

export class LongTimePriceDto {
  @IsDefined() @IsNotEmpty() id: string;
  @Min(0) @IsNumber() @ToNumber() @Sometimes() price?: number;
  @IsIn([1, 0]) @IsInt() @ToNumber() @Sometimes() status?: number;
}

export class LastWeekPriceDto {
  @Sometimes() @IsIn(['thursday', 'saturday', 'friday']) day?: string;
  @Min(0) @IsNumber() @ToNumber() @Sometimes() price?: number;
}

/** `UpdateUnitPriceRequest`. */
export class UpdateUnitPriceDto {
  @Trimmed() @IsNotEmpty() @IsIn(['day', 'hour']) type: string;

  @IsMoneyText() @IsNumber() @ToNumber() @Sometimes() price?: number;

  /** Hour price of a unit that also rents by the day; null or "" clears it. */
  @IsMoneyText() @IsNumber() @ToNumber() @IfFilled() hour_price?: number | null;

  @Sometimes()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LongTimePriceDto)
  long_time_prices?: LongTimePriceDto[];

  @Sometimes()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LastWeekPriceDto)
  last_week_price?: LastWeekPriceDto[];

  @IsMoneyText() @IsNumber() @ToNumber() @Sometimes() deposit?: number;

  @Min(0) @IsInt() @ToNumber() @IsDefined() less_time_reservation: number;
  @IsInt() @ToNumber() @IsDefined() more_time_reservation: number;
}
