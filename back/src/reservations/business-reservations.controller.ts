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
import { BusinessAuth } from '../auth/guards/auth.decorators';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { filterText, MSG, orNotFound } from '../catalog/common/http';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { Page } from '../common/pagination/page-request.decorator';
import type { PageRequest } from '../common/pagination/paginate';
import type { User } from '../generated/prisma/client';
import { PaymentMethodsService } from '../finance/payment-methods/payment-methods.service';
import { ReservationPriceDto } from '../pricing/calculator/reservation-price.dto';
import { AddReservationDto } from './booking/add-reservation.dto';
import { ReservationActions } from './lifecycle/reservation-actions.service';
import {
  CancellationDto,
  UpdateReservationDto,
} from './lifecycle/lifecycle.dto';
import { ReservationEdit } from './lifecycle/reservation-edit.service';
import { isTruthyFlag } from './common/flags';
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

/** Reservations of the logged-in lessor (`business/reservation`). Fixed paths come before `:id`. */
@Controller('business/reservation')
@BusinessAuth()
export class BusinessReservationsController {
  constructor(
    private readonly routes: ReservationRoutes,
    private readonly queries: ReservationQueries,
    private readonly actions: ReservationActions,
    private readonly paymentMethods: PaymentMethodsService,
    private readonly edit: ReservationEdit,
  ) {}

  @Get('payment-methods')
  @ResponseMessage('Payment methods retrieved successfully.')
  methods(@CurrentUser() user: User) {
    return this.paymentMethods.forBooking(user.id);
  }

  @Post('add')
  @ResponseMessage(MSG.created)
  add(@Body() dto: AddReservationDto, @CurrentUser() user: User) {
    return this.routes.book({ actor: 'business', id: user.id }, dto);
  }

  @Get()
  @ResponseMessage(MSG.displayed)
  list(
    @Query() query: Record<string, unknown>,
    @Page() page: PageRequest,
    @CurrentUser() user: User,
  ) {
    return this.queries.list(this.scope(user), filtersOf(query), page);
  }

  @Get('getPropertiesAndUnitsForBusiness')
  @ResponseMessage(MSG.displayed)
  unitsForBooking(@CurrentUser() user: User) {
    return this.queries.unitsForBooking(user.id);
  }

  @Get('WithFilters')
  @ResponseMessage(MSG.displayed)
  filtered(
    @Query() query: Record<string, unknown>,
    @Page() page: PageRequest,
    @CurrentUser() user: User,
  ) {
    return this.queries.listOwn(this.scope(user), filtersOf(query), page);
  }

  @Post('CalculateTheReservationPrice')
  @HttpCode(200)
  @ResponseMessage('operation completed successfully')
  quote(@Body() dto: ReservationPriceDto, @CurrentUser() user: User) {
    return this.routes.quote(dto, { actor: 'business', id: user.id });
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

  /** `cancellation_request` is a boolean in the path; the reply message depends on it. */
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
    @CurrentUser() user: User,
  ) {
    return this.actions.cancel(
      { actor: 'business', id: user.id },
      reservationId ?? '',
      isTruthyFlag(request),
      dto,
      page,
    );
  }

  /** A GET that changes state, as in the old API. */
  @Get('accept/:id')
  @ResponseMessage('Reservation accepted successfully.')
  accept(@Param('id') id: string, @CurrentUser() user: User) {
    return this.actions.accept(user.id, id);
  }

  /** New dates (reception bookings: priced again, invoice updated) and/or the note. */
  @Put('update/:id')
  @ResponseMessage(MSG.updated)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateReservationDto,
    @CurrentUser() user: User,
  ) {
    orNotFound(await this.edit.update(user.id, id, dto));
    return orNotFound(await this.queries.show(this.scope(user), id));
  }

  @Get(':id')
  @ResponseMessage(MSG.displayed)
  async show(@Param('id') id: string, @CurrentUser() user: User) {
    return orNotFound(await this.queries.show(this.scope(user), id));
  }

  /** Only a cancelled booking can be deleted (soft delete). */
  @Delete(':id')
  @HttpCode(200)
  @ResponseMessage(MSG.deleted)
  async remove(@Param('id') id: string, @CurrentUser() user: User) {
    return orNotFound(await this.actions.removeCancelled(user.id, id));
  }

  private scope(user: User): ReservationScope {
    return { kind: 'business', id: user.id };
  }
}
