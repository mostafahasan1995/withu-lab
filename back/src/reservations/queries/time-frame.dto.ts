import { IsOptional } from 'class-validator';
import { BookingDatesDto } from '../../pricing/calculator/reservation-price.dto';

/** `BookingDatesRequest` of `checkUnitsAvailabilityByTimeFrame`: the dates and the rent type. */
export class TimeFrameDto extends BookingDatesDto {
  @IsOptional() rent_type?: string;
}
