import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { Trimmed } from '../../common/validation/trimmed.decorator';
import { ToNumber } from '../support/transforms';

export const MENU_TYPES = ['ordinary', 'business'] as const;
export const MENU_TARGETS = ['self', 'blank', 'top'] as const;
export type MenuTypeName = (typeof MENU_TYPES)[number];
type MenuTarget = (typeof MENU_TARGETS)[number];
const URL_OPTIONS = { require_protocol: true, require_tld: false };

const withoutPage = (menu: AddMenuDto) => !menu.idPage;

/** Old Menu AddRequest: a page link needs only `idPage`, a free link needs text, url and target. */
export class AddMenuDto {
  @IsNotEmpty()
  @IsIn(MENU_TYPES)
  type: MenuTypeName;

  @IsOptional()
  @IsString()
  idPage?: string;

  @ValidateIf(withoutPage)
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  text?: string;

  @ValidateIf(withoutPage)
  @Trimmed()
  @IsNotEmpty()
  @IsUrl(URL_OPTIONS)
  url?: string;

  @ValidateIf(withoutPage)
  @IsNotEmpty()
  @IsIn(MENU_TARGETS)
  target?: MenuTarget;
}

/** Old Menu UpdateRequest (the id comes from the path). */
export class UpdateMenuDto {
  @Sometimes()
  @Trimmed()
  @IsString()
  text?: string;

  @Sometimes()
  @Trimmed()
  @IsUrl(URL_OPTIONS)
  url?: string;

  @Sometimes()
  @IsIn(MENU_TARGETS)
  target?: MenuTarget;
}

export class MenuPositionDto {
  @IsNotEmpty()
  @IsString()
  id: string;

  @IsOptional()
  @IsString()
  parent_id?: string | null;

  @ToNumber()
  @IsInt()
  @Min(1)
  position: number;
}

/** Old Menu UpdateRankingRequest. */
export class UpdateRankingDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MenuPositionDto)
  menu?: MenuPositionDto[];
}
