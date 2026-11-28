import { Transform } from 'class-transformer';
import { IsNotEmpty } from 'class-validator';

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
