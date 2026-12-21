import { applyDecorators } from '@nestjs/common';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { Between } from '../../common/validation/between.decorator';
import { Trimmed } from '../../common/validation/trimmed.decorator';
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

/** Whole stars, 1 to 5 (the web's star rows). */
const stars = () =>
  applyDecorators(ToNumber(), IsNotEmpty(), IsInt(), Between(1, 5));

/**
 * «قيّم إقامتك» (`POST ordinaries/reservation/:id/review`, style 422): the unit's five scores and
 * its optional comment (`reason`), and the host's rating with its required reason.
 */
export class StayReviewDto {
  @stars()
  cleanliness: number;

  @stars()
  accuracy: number;

  @stars()
  check_in: number;

  @stars()
  communication: number;

  @stars()
  value: number;

  /** Comment on the unit (optional). */
  @Trimmed()
  @IsOptional()
  @IsString()
  reason?: string | null;

  @stars()
  host_rating: number;

  @Trimmed()
  @IsNotEmpty()
  @IsString()
  host_reason: string;
}
