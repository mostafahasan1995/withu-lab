import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import type { User } from '../../generated/prisma/client';
import { businessCaller } from '../common/caller';
import { MSG, orNotFoundIfEmpty } from '../common/http';
import { UnitAccess } from '../common/unit-access.service';
import { BlockedDatesDto, DeleteBlockedDatesDto } from './blocked-date.dto';
import { BlockedDateService } from './blocked-date.service';

/** Blocked days of a unit (`business/addBlockedDate|indexBlockedDate|deleteBlockedDate/{unit id}`). */
@Controller('business')
@BusinessAuth()
export class BlockedDatesController {
  constructor(
    private readonly blocked: BlockedDateService,
    private readonly access: UnitAccess,
  ) {}

  @Post('addBlockedDate/:id')
  @ResponseMessage(MSG.created)
  async store(
    @Param('id') id: string,
    @Body() dto: BlockedDatesDto,
    @CurrentUser() user: User,
  ) {
    await this.access.require(id, businessCaller(user.id));
    return this.blocked.store(id, dto.blocked_dates);
  }

  @Get('indexBlockedDate/:id')
  @ResponseMessage(MSG.displayed)
  async index(@Param('id') id: string, @CurrentUser() user: User) {
    await this.access.require(id, businessCaller(user.id));
    return this.blocked.list(id);
  }

  /** POST used for delete: the body lists the days in `blocked_date`. */
  @Post('deleteBlockedDate/:id')
  @HttpCode(200)
  @ResponseMessage(MSG.deleted)
  async remove(
    @Param('id') id: string,
    @Body() dto: DeleteBlockedDatesDto,
    @CurrentUser() user: User,
  ) {
    await this.access.require(id, businessCaller(user.id));
    return orNotFoundIfEmpty(await this.blocked.remove(id, dto.blocked_date));
  }
}
