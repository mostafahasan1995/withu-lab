import { Injectable } from '@nestjs/common';
import { AvailabilityService } from '../pricing/calculator/availability.service';
import { BookingDatesService } from '../pricing/calculator/booking-dates.service';
import { PriceCalculator } from '../pricing/calculator/price-calculator.service';
import type { ReservationPriceDto } from '../pricing/calculator/reservation-price.dto';
import { ownerOf } from '../pricing/snapshot/price-snapshot.service';
import type { AddReservationDto } from './booking/add-reservation.dto';
import { BookingService } from './booking/booking.service';
import type { BookingCaller } from './booking/booking-request-checks';
import { presentReservation } from './common/reservation-presenter';
import { TimeFrameService } from './queries/time-frame.service';
import type { TimeFrameDto } from './queries/time-frame.dto';

/**
 * The steps of the reservation routes that business and tenant controllers share:
 * price quote, calendar, availability and booking.
 */
@Injectable()
export class ReservationRoutes {
  constructor(
    private readonly calculator: PriceCalculator,
    private readonly dates: BookingDatesService,
    private readonly availability: AvailabilityService,
    private readonly timeFrames: TimeFrameService,
    private readonly booking: BookingService,
  ) {}

  /** The quote is saved as a snapshot that only the caller can book from. */
  quote(dto: ReservationPriceDto, caller: BookingCaller) {
    return this.calculator.calculate(dto, ownerOf(caller.actor, caller.id));
  }

  async calendar(dto: TimeFrameDto) {
    return this.availability.calendar(await this.dates.unitIds(dto));
  }

  async timeFrame(dto: TimeFrameDto) {
    const unitIds = await this.dates.unitIds(dto);
    return this.timeFrames.check(
      unitIds,
      dto.start_date,
      dto.end_date,
      dto.rent_type,
    );
  }

  /** The new reservation; with the online payment to open when the tenant has to pay now. */
  async book(caller: BookingCaller, dto: AddReservationDto) {
    const { reservation, payment } = await this.booking.book(caller, dto);
    return { ...presentReservation(reservation), ...(payment && { payment }) };
  }
}
