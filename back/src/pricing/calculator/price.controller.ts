import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { MSG } from '../../catalog/common/http';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { OptionalOwner } from '../snapshot/optional-owner.service';
import { AvailabilityService } from './availability.service';
import { PriceCalculator } from './price-calculator.service';
import { BookingDatesDto, ReservationPriceDto } from './reservation-price.dto';
import { BookingDatesService } from './booking-dates.service';

/** Public price and availability routes (`reservation/...`). */
@Controller('reservation')
export class PriceController {
  constructor(
    private readonly calculator: PriceCalculator,
    private readonly owners: OptionalOwner,
    private readonly dates: BookingDatesService,
    private readonly availability: AvailabilityService,
  ) {}

  @Post('getOverlappingDaysWithHours')
  @HttpCode(200)
  @ResponseMessage(MSG.displayed)
  async overlappingDays(@Body() dto: BookingDatesDto) {
    return this.availability.calendar(await this.dates.unitIds(dto));
  }

  /** Public: a logged-in business or tenant token makes the snapshot theirs. */
  @Post('CalculateTheReservationPrice')
  @HttpCode(200)
  @ResponseMessage('operation completed successfully')
  async calculate(@Body() dto: ReservationPriceDto, @Req() request: Request) {
    return this.calculator.calculate(dto, await this.owners.of(request));
  }
}
