import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Sometimes } from '../common/validation/sometimes.decorator';
import { Trimmed } from '../common/validation/trimmed.decorator';

/** Old Add*Request of the experience dictionaries (style 422). */
export class AddNameDto {
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;
}

/** Old Update*Request: the name is optional. */
export class UpdateNameDto {
  @Sometimes()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  name?: string;
}
