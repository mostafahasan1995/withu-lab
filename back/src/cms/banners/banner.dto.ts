import { IsIn, IsNotEmpty, IsString, IsUrl, MaxLength } from 'class-validator';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { Trimmed } from '../../common/validation/trimmed.decorator';
import { ToNumber } from '../support/transforms';

const URL_OPTIONS = { require_protocol: true, require_tld: false };

/** Old `Banner\AddRequest`. The `image` file is checked separately. */
export class AddBannerDto {
  @Trimmed()
  @IsNotEmpty()
  title: string;

  @Trimmed()
  @IsNotEmpty()
  description: string;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  name_button: string;

  @Trimmed()
  @IsNotEmpty()
  @IsUrl(URL_OPTIONS)
  link: string;

  @ToNumber()
  @IsNotEmpty()
  @IsIn([1, 2])
  num_slider: number;
}

/** Old `Banner\UpdateRequest`: every field is optional. */
export class UpdateBannerDto {
  @Sometimes()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  title?: string;

  @Sometimes()
  @Trimmed()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @Sometimes()
  @Trimmed()
  @IsString()
  name_button?: string;

  @Sometimes()
  @Trimmed()
  @IsUrl(URL_OPTIONS)
  link?: string;

  @Sometimes()
  @IsIn(['active', 'inactive'])
  status?: 'active' | 'inactive';

  @Sometimes()
  @ToNumber()
  @IsIn([1, 2])
  num_slider?: number;
}
