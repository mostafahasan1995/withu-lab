import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

class SearchInfoDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsArray()
  search_on_columns?: string[];
}

/** ListRequest of the old API. `with` and `ranges` are accepted but have no effect (no relations; the old range code never ran). */
export class ExchangeRateQueryDto {
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(0)
  per_page?: number;

  @IsOptional()
  @IsArray()
  columns?: string[];

  @IsOptional()
  @IsArray()
  filters?: unknown[];

  @IsOptional()
  @IsArray()
  with?: unknown[];

  @Type(() => SearchInfoDto)
  @ValidateNested()
  @IsOptional()
  searchInfo?: SearchInfoDto;

  @IsOptional()
  @IsString()
  orderBy?: string;

  @IsOptional()
  @IsIn(['asc', 'desc'])
  orderDirection?: 'asc' | 'desc';

  @IsOptional()
  @IsArray()
  ranges?: unknown[];
}
