import { Type } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  Matches,
  ValidateBy,
  ValidateNested,
  type ValidationOptions,
} from 'class-validator';
import { Trimmed } from '../../common/validation/trimmed.decorator';

/** Laravel `date_format:Y-m-d`. */
function IsDateYmd(options?: ValidationOptions) {
  return ValidateBy(
    {
      // Reported as the `date_format` rule with the `Y-m-d` format (see RULES).
      name: 'isDateYmd',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(value) &&
          !Number.isNaN(Date.parse(`${value}T00:00:00Z`)),
        defaultMessage: () => '$property does not match the format Y-m-d',
      },
    },
    options,
  );
}

export class BlockedDateItemDto {
  @Trimmed() @IsNotEmpty() @IsDateYmd() date: string;

  @IsOptional()
  @IsArray()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { each: true })
  hours?: string[] | null;
}

/** `BlockedDateRequest`. */
export class BlockedDatesDto {
  @IsArray()
  @IsNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => BlockedDateItemDto)
  blocked_dates: BlockedDateItemDto[];
}

/** `deleteBlockedDate` has no request class: the dates are read from the body as is. */
export class DeleteBlockedDatesDto {
  @IsOptional() blocked_date?: unknown;
}
