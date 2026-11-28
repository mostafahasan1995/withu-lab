import { applyDecorators } from '@nestjs/common';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { Between } from '../../common/validation/between.decorator';
import { ToNumber } from '../../cms/support/transforms';

const score = () =>
  applyDecorators(ToNumber(), IsNotEmpty(), IsNumber(), Between(1, 5));

/** Old AddUnitReviewRequest (style 422). */
export class AddUnitReviewDto {
  @IsNotEmpty()
  @IsString()
  unit_id: string;

  @score()
  cleanliness: number;

  @score()
  accuracy: number;

  @score()
  check_in: number;

  @score()
  communication: number;

  @score()
  value: number;

  @IsOptional()
  @IsString()
  reason?: string | null;
}

/** Old BusinessReviewRequest. */
export class BusinessReviewDto {
  @IsNotEmpty()
  @IsString()
  user_id: string;

  @ToNumber()
  @IsNotEmpty()
  @IsInt()
  @Between(1, 5)
  rating: number;

  @IsNotEmpty()
  @IsString()
  reason: string;
}
