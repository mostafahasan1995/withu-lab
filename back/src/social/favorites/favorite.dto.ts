import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/** Old AddFavoriteRequest. */
export class AddFavoriteDto {
  @IsNotEmpty()
  @IsString()
  unit_id: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  group_name?: string;

  @IsOptional()
  @IsString()
  favorite_id?: string;
}

/** Old UpdateFavoriteRequest (style 422). */
export class UpdateFavoriteDto {
  @IsNotEmpty()
  @IsString()
  favorite_id: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  group_name: string;
}

/** Old addNoteToFavoriteUnitRequest. */
export class AddNoteDto {
  @IsNotEmpty()
  @IsString()
  unit_id: string;

  @IsNotEmpty()
  @IsString()
  favorite_id: string;

  @IsOptional()
  @IsString()
  note?: string | null;
}
