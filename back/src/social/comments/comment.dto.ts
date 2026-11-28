import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Old CommentRequest (style 422). */
export class UnitCommentDto {
  @IsNotEmpty()
  @IsString()
  body: string;

  @IsNotEmpty()
  @IsString()
  unit_id: string;
}

/** Old AddComment. */
export class ExperienceCommentDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  body: string;

  @IsNotEmpty()
  @IsString()
  exciting_experience_id: string;
}
