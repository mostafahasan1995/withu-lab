import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { MSG } from '../../catalog/common/http';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import { AddDealDto, UpdateDealDto } from './deal.dto';
import { DealService } from './deal.service';

/** Deals of the logged-in business user (`business/deal`). */
@Controller('business/deal')
@BusinessAuth()
export class DealsController {
  constructor(private readonly deals: DealService) {}

  @Get()
  @ResponseMessage(MSG.displayed)
  index(@Page() page: PageRequest, @CurrentUser() user: User) {
    return this.deals.index(page, user.id);
  }

  @Post('add')
  @ResponseMessage(MSG.created)
  add(@Body() dto: AddDealDto, @CurrentUser() user: User) {
    return this.deals.add(dto, user.id);
  }

  /** POST used for update; `{id?}` is optional in the path (a missing id fails validation). */
  @Post(['update', 'update/:id'])
  @HttpCode(200)
  @ResponseMessage(MSG.updated)
  update(
    @Param('id') id: string | undefined,
    @Body() dto: UpdateDealDto,
    @CurrentUser() user: User,
  ) {
    return this.deals.update(id, dto, user.id);
  }

  @Get('units')
  @ResponseMessage(MSG.displayed)
  units(
    @Page() page: PageRequest,
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: User,
  ) {
    return this.deals.units(page, query, user.id);
  }

  @Delete([':id', ''])
  @ResponseMessage('Delete data successfully')
  async remove(
    @Param('id') id: string | undefined,
    @CurrentUser() user: User,
  ): Promise<null> {
    await this.deals.remove(id, user.id);
    return null;
  }
}
