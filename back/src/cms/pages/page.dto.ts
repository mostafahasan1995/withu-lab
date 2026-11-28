import { IsIn, IsInt, IsNotEmpty } from 'class-validator';
import { Trimmed } from '../../common/validation/trimmed.decorator';
import { ToNumber } from '../support/transforms';

/** Old `addPageRequest`. */
export class AddPageDto {
  @Trimmed()
  @IsNotEmpty()
  name: string;

  @Trimmed()
  @IsNotEmpty()
  title: string;

  @Trimmed()
  @IsNotEmpty()
  sub_title: string;

  @IsNotEmpty()
  @IsIn(['active', 'inactive'])
  status: 'active' | 'inactive';

  @Trimmed()
  @IsNotEmpty()
  body: string;

  @ToNumber()
  @IsNotEmpty()
  @IsInt()
  serial_number: number;

  @Trimmed()
  @IsNotEmpty()
  meta_keywords: string;

  @Trimmed()
  @IsNotEmpty()
  meta_description: string;
}

/** Old `updatePageRequest`: the same fields, the id comes from the path. */
export class UpdatePageDto extends AddPageDto {}
