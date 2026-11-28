import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Min,
} from 'class-validator';

const toNumber = ({ value }: { value: unknown }) =>
  typeof value === 'string' &&
  value.trim() !== '' &&
  !Number.isNaN(Number(value))
    ? Number(value)
    : value;

// Laravel's `boolean` rule accepts true, false, 1, 0, "1" and "0".
const toBoolean = ({ value }: { value: unknown }) => {
  if (value === 1 || value === '1' || value === 'true') return true;
  if (value === 0 || value === '0' || value === 'false') return false;
  return value;
};

/** ExchangeRateRequest. The "pair already exists" and "different" rules need the database and run in the service. */
export class ExchangeRateDto {
  @IsNotEmpty()
  @IsString()
  @Length(3, 3)
  base_currency: string;

  @IsNotEmpty()
  @IsString()
  @Length(3, 3)
  target_currency: string;

  @Transform(toNumber)
  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  rate: number;

  @Transform(toBoolean)
  @IsOptional()
  @IsBoolean()
  auto_update?: boolean;
}
