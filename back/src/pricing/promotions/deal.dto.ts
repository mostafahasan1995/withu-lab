import { IsIn, IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';
import { ToNumber } from '../../catalog/common/dto-helpers';
import { Sometimes } from '../../common/validation/sometimes.decorator';

/** `addDealRequest` [V400]. Unit ownership and the price limit are checked in `DealService`. */
export class AddDealDto {
  @IsString() @IsNotEmpty() unit_id: string;

  @ToNumber() @IsNumber() @Min(0) price: number;
}

/** `UpdateDealInfoRequest` [V400]. */
export class UpdateDealDto {
  @Sometimes() @IsIn(['active', 'inactive']) status?: 'active' | 'inactive';

  @Sometimes() @ToNumber() @IsNumber() @Min(0) price?: number;
}
