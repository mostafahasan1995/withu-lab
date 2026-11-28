import {
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { ToNumber } from '../../catalog/common/dto-helpers';
import { IsDateSameOrAfter } from '../../common/validation/laravel-rules';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { Check, IsDateOnOrBefore } from '../common/dto';

const percentInRange = (value: unknown, o: Record<string, unknown>) =>
  o.type_offer !== 'percent' ||
  (typeof value === 'number' && value >= 0 && value <= 100);
const percentIsInteger = (value: unknown, o: Record<string, unknown>) =>
  o.type_offer !== 'percent' || Number.isInteger(value);
const eitherPresent = (o: Record<string, unknown>) =>
  o.type_offer !== undefined || o.value_offer !== undefined;

/** `StoreOfferRequest` [V422]. The unit and the date conflict are checked in `OfferService`. */
export class StoreOfferDto {
  @IsString() @IsNotEmpty() @MaxLength(255) name: string;

  @ToNumber() @IsInt() @Min(0) num_usage: number;

  @Sometimes() @IsIn(['active', 'inactive']) status?: 'active' | 'inactive';

  @IsIn(['fixed', 'percent']) type_offer: 'fixed' | 'percent';

  @IsDateString() @IsDateOnOrBefore('to') from: string;

  @IsDateString() @IsDateSameOrAfter('from') to: string;

  @IsString() @IsNotEmpty() unit_id: string;

  @ToNumber()
  @IsNumber()
  @Min(0)
  @Check(percentInRange, 'The percent offer value must be between 0 and 100.')
  value_offer: number;
}

/** `UpdateOfferRequest` [V422]. */
export class UpdateOfferDto {
  @Sometimes() @IsString() @IsNotEmpty() @MaxLength(255) name?: string;

  @Sometimes() @ToNumber() @IsInt() @Min(0) num_usage?: number;

  @Sometimes() @IsIn(['active', 'inactive']) status?: 'active' | 'inactive';

  @ValidateIf(eitherPresent)
  @IsNotEmpty()
  @IsIn(['fixed', 'percent'])
  type_offer?: 'fixed' | 'percent';

  @Sometimes() @IsDateString() @IsDateOnOrBefore('to') from?: string;

  @Sometimes() @IsDateString() @IsDateSameOrAfter('from') to?: string;

  @Sometimes() @IsString() @IsNotEmpty() unit_id?: string;

  @ValidateIf(eitherPresent)
  @IsNotEmpty()
  @ToNumber()
  @IsNumber()
  @Min(0)
  @Check(percentInRange, 'The percent offer value must be between 0 and 100.')
  @Check(percentIsInteger, 'The percent offer value must be an integer.')
  value_offer?: number;
}
