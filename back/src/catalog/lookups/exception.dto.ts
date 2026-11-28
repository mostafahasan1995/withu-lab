import {
  IsInt,
  IsString,
  MaxLength,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { Trimmed } from '../../common/validation/trimmed.decorator';
import { ToNumber } from '../common/dto-helpers';

/** `ExceptionRequest` GET rules: `per_page` is 1..100 (default 50). */
export class ExceptionPageQuery {
  @Sometimes() @ToNumber() @IsInt() @Min(1) @Max(100) per_page?: number;
}

/** `ExceptionRequest` POST and PUT rules. */
export class ExceptionBodyDto {
  @MaxLength(255)
  @MinLength(3)
  @IsString()
  @Sometimes()
  @Trimmed()
  title?: string;

  @MaxLength(1000)
  @MinLength(3)
  @IsString()
  @Sometimes()
  @Trimmed()
  description?: string;
}
