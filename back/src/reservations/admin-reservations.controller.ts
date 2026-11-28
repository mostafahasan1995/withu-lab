import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import { AdminAuth } from '../auth/guards/auth.decorators';
import { filterText, MSG, orNotFound } from '../catalog/common/http';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { Page } from '../common/pagination/page-request.decorator';
import type { PageRequest } from '../common/pagination/paginate';
import { HandleCancellationDto } from './lifecycle/lifecycle.dto';
import { ReservationActions } from './lifecycle/reservation-actions.service';
import {
  ReservationQueries,
  type ReservationScope,
} from './queries/reservation-queries.service';

const ADMIN: ReservationScope = { kind: 'admin' };

/** Reservations and cancellation requests for the admin (`admin/reservation`). Fixed paths come before `:id`. */
@Controller('admin/reservation')
@AdminAuth()
export class AdminReservationsController {
  constructor(
    private readonly queries: ReservationQueries,
    private readonly actions: ReservationActions,
  ) {}

  @Get('cancellationRequests')
  @ResponseMessage(MSG.displayed)
  requests(@Query('status') status: unknown, @Page(0) page: PageRequest) {
    return this.actions.cancellationRequests(filterText(status), page);
  }

  @Put('handleCancellation')
  @HttpCode(200)
  @ResponseMessage('Cancellation request processed successfully.')
  handle(@Body() dto: HandleCancellationDto) {
    return this.actions.handleCancellation(dto);
  }

  @Get()
  @ResponseMessage(MSG.displayed)
  list(@Query() query: Record<string, unknown>, @Page() page: PageRequest) {
    return this.queries.list(
      ADMIN,
      {
        id: filterText(query.id),
        status: filterText(query.status),
        from_date: filterText(query.from_date),
        to_date: filterText(query.to_date),
      },
      page,
    );
  }

  @Get(':id')
  @ResponseMessage(MSG.displayed)
  async show(@Param('id') id: string) {
    return orNotFound(await this.queries.show(ADMIN, id));
  }
}
