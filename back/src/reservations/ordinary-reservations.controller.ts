import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { OrdinaryAuth } from '../auth/guards/auth.decorators';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { filterText, MSG, orNotFound } from '../catalog/common/http';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { Page } from '../common/pagination/page-request.decorator';
import type { PageRequest } from '../common/pagination/paginate';
import type { UserOrdinary } from '../generated/prisma/client';
import { ReservationPriceDto } from '../pricing/calculator/reservation-price.dto';
import { AddReservationDto } from './booking/add-reservation.dto';
import { isTruthyFlag } from './common/flags';
import {
  BookingGiftDto,
  CancellationDto,
  CompleteReservationDto,
} from './lifecycle/lifecycle.dto';
import { ReservationCheckout } from './booking/reservation-checkout.service';
import { ReservationActions } from './lifecycle/reservation-actions.service';
import {
  ReservationQueries,
  type ReservationFilters,
  type ReservationScope,
} from './queries/reservation-queries.service';
import { TimeFrameDto } from './queries/time-frame.dto';
import { ReservationRoutes } from './reservation-routes.service';

const filtersOf = (query: Record<string, unknown>): ReservationFilters => ({
  id: filterText(query.id),
  status: filterText(query.status),
  from_date: filterText(query.from_date),
  to_date: filterText(query.to_date),
  unit_id: filterText(query.unit_id),
  payment_status: filterText(query.payment_status),
  search: filterText(query.search),
  sort: filterText(query.sort),
});

/** Reservations of the logged-in tenant (`ordinaries/reservation`). Fixed paths come before `:id`. */
@Controller('ordinaries/reservation')
@OrdinaryAuth()
export class OrdinaryReservationsController {
  constructor(
    private readonly routes: ReservationRoutes,
    private readonly queries: ReservationQueries,
    private readonly actions: ReservationActions,
    private readonly checkout: ReservationCheckout,
  ) {}

  /** Opens the online payment of the deposit or full price when the unit books at once. */
  @Post('add')
  @ResponseMessage(MSG.created)
  add(@Body() dto: AddReservationDto, @CurrentUser() user: UserOrdinary) {
    return this.routes.book({ actor: 'ordinary', id: user.id }, dto);
  }

  @Get()
  @ResponseMessage(MSG.displayed)
  list(
    @Query() query: Record<string, unknown>,
    @Page() page: PageRequest,
    @CurrentUser() user: UserOrdinary,
  ) {
    return this.queries.list(this.scope(user), filtersOf(query), page);
  }

  @Get('WithFilters')
  @ResponseMessage(MSG.displayed)
  filtered(
    @Query() query: Record<string, unknown>,
    @Page() page: PageRequest,
    @CurrentUser() user: UserOrdinary,
  ) {
    return this.queries.listOwn(this.scope(user), filtersOf(query), page);
  }

  @Post('CalculateTheReservationPrice')
  @HttpCode(200)
  @ResponseMessage('operation completed successfully')
  quote(@Body() dto: ReservationPriceDto, @CurrentUser() user: UserOrdinary) {
    return this.routes.quote(dto, { actor: 'ordinary', id: user.id });
  }

  @Post('getOverlappingDaysWithHours')
  @HttpCode(200)
  @ResponseMessage(MSG.displayed)
  calendar(@Body() dto: TimeFrameDto) {
    return this.routes.calendar(dto);
  }

  @Post('checkUnitsAvailabilityByTimeFrame')
  @HttpCode(200)
  @ResponseMessage(MSG.displayed)
  timeFrame(@Body() dto: TimeFrameDto) {
    return this.routes.timeFrame(dto);
  }

  @Post([
    'cancellation',
    'cancellation/:reservationId',
    'cancellation/:reservationId/:cancellationRequest',
  ])
  @HttpCode(200)
  cancel(
    @Param('reservationId') reservationId: string | undefined,
    @Param('cancellationRequest') request: string | undefined,
    @Body() dto: CancellationDto,
    @Page() page: PageRequest,
    @CurrentUser() user: UserOrdinary,
  ) {
    return this.actions.cancel(
      { actor: 'ordinary', id: user.id },
      reservationId ?? '',
      isTruthyFlag(request),
      dto,
      page,
    );
  }

  @Post('bookingGift')
  @HttpCode(200)
  @ResponseMessage('Booking gifted successfully')
  gift(@Body() dto: BookingGiftDto, @CurrentUser() user: UserOrdinary) {
    return this.actions.gift(user.id, dto);
  }

  /** Opens the online payment of an accepted reservation; the webhook confirms it. */
  @Put(['complete', 'complete/:reservationId'])
  @HttpCode(200)
  @ResponseMessage('Reservation has been completed successfully.')
  complete(
    @Param('reservationId') reservationId: string | undefined,
    @Body() dto: CompleteReservationDto,
    @CurrentUser() user: UserOrdinary,
  ) {
    return this.actions.complete(user.id, reservationId ?? '', dto);
  }

  /**
   * One online payment of the tenant's own reservations (404 for any other): the web result page
   * polls it until it is no longer `pending` (`paid`, `failed` or `cancelled`).
   */
  @Get('payments/:paymentId')
  @ResponseMessage(MSG.displayed)
  async payment(
    @Param('paymentId') paymentId: string,
    @CurrentUser() user: UserOrdinary,
  ) {
    return orNotFound(await this.checkout.paymentOf(user.id, paymentId));
  }

  @Get(':id')
  @ResponseMessage(MSG.displayed)
  async show(@Param('id') id: string, @CurrentUser() user: UserOrdinary) {
    return orNotFound(await this.queries.show(this.scope(user), id));
  }

  /** Always 404: a tenant never owns the lessor side of a reservation (the old check compared the lessor id). */
  @Delete(':id')
  @HttpCode(200)
  @ResponseMessage(MSG.deleted)
  async remove(@Param('id') id: string, @CurrentUser() user: UserOrdinary) {
    return orNotFound(await this.actions.remove(user.id, id));
  }

  private scope(user: UserOrdinary): ReservationScope {
    return { kind: 'ordinary', id: user.id };
  }
}
