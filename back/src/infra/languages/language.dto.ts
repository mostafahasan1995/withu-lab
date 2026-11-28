import { Transform } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';

/** LanguagesRequest: both fields are optional. */
export class LanguageDto {
  @IsOptional()
  name?: string;

  @Transform(({ value }: { value: unknown }) =>
    value === '0' || value === '1' ? Number(value) : value,
  )
  @IsOptional()
  @IsIn([0, 1])
  status?: number;
}
