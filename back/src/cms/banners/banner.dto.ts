import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { Trimmed } from '../../common/validation/trimmed.decorator';
import { ToNumber } from '../support/transforms';

const URL_OPTIONS = { require_protocol: true, require_tld: false };
/** Most banners one drag and drop may order (far more than the sliders show). */
export const MAX_RANKED_BANNERS = 500;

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

/** The banner ids in their new display order (drag and drop of the admin list). */
export class BannerRankingDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_RANKED_BANNERS)
  @IsString({ each: true })
  ids: string[];
}
