import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trimmed } from '../../common/validation/trimmed.decorator';

// Laravel stores these as text whatever the client sends.
const asText = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'number' ? String(value) : value,
  );

/** CityRequest. The optional `image` file is read separately. */
export class CityDto {
  @asText()
  @IsNotEmpty()
  name: string;

  /**
   * Optional English name. City names are proper nouns that machine translation gets wrong
   * (جدة becomes "grandmother"), so the English translation uses this name when it is set.
   * An empty value clears it; leaving it out keeps the current one.
   */
  @Trimmed()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name_en?: string;

  @asText()
  @IsNotEmpty()
  center_latitude: string;

  @asText()
  @IsNotEmpty()
  center_longitude: string;

  @asText()
  @IsNotEmpty()
  southwest_latitude: string;

  @asText()
  @IsNotEmpty()
  northeast_latitude: string;

  @asText()
  @IsNotEmpty()
  southwest_longitude: string;

  @asText()
  @IsNotEmpty()
  northeast_longitude: string;
}
