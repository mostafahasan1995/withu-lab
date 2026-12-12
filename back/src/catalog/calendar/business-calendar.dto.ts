import {
  IsDefined,
  IsIn,
  IsNumber,
  ValidateBy,
  type ValidationOptions,
} from 'class-validator';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { ToNumber } from '../common/dto-helpers';
import { IsMoneyText } from '../prices/price.dto';
import { IfFilled } from '../units/unit.dto';
import { isDay } from './calendar-days';

/** Laravel `date_format:Y-m-d` (a real day). */
function IsDay(options?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'dateFormat',
      constraints: ['Y-m-d'],
      validator: {
        validate: (value: unknown) => isDay(value),
        defaultMessage: () => '$property does not match the format Y-m-d',
      },
    },
    options,
  );
}

export const DAY_STATUSES = ['available', 'blocked'] as const;
export type DayStatus = (typeof DAY_STATUSES)[number];

/**
 * `PUT business/calendar/{unit}/days`: one day (`from`) or the days `from`..`to`. `status`
 * blocks or frees them, `price` sets their own price (null or "" removes it: the weekend or base
 * price counts again). At least one of the two.
 */
export class UpdateCalendarDaysDto {
  @IsDay() @IsDefined() from: string;

  @Sometimes() @IsDay() to?: string;

  @Sometimes() @IsIn([...DAY_STATUSES]) status?: DayStatus;

  @IsMoneyText() @IsNumber() @ToNumber() @IfFilled() price?: number | null;
}

/** `PUT business/calendar/{unit}/base-price`: `prices.price` (the night price; an hour unit's hour price). */
export class UpdateBasePriceDto {
  @IsMoneyText() @IsNumber() @ToNumber() @IsDefined() price: number;
}
