import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { MSG, orNotFound } from '../../catalog/common/http';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import type { User } from '../../generated/prisma/client';
import { PayoutMethodDto } from './payout-method.dto';
import { PayoutMethodsService } from './payout-methods.service';

/** Lessor payout method (`business/wayToReceive`). */
@Controller('business/wayToReceive')
@BusinessAuth()
export class PayoutMethodsController {
  constructor(private readonly payouts: PayoutMethodsService) {}

  @Post()
  @ResponseMessage(MSG.created)
  create(@Body() dto: PayoutMethodDto, @CurrentUser() user: User) {
    return this.payouts.create(user.id, dto);
  }

  @Get('show')
  @ResponseMessage('common.ok')
  show(@CurrentUser() user: User) {
    return this.payouts.show(user.id);
  }

  /** Answers 201 like the old route. */
  @Put(':id')
  @HttpCode(201)
  @ResponseMessage(MSG.updated)
  replace(@Body() dto: PayoutMethodDto, @CurrentUser() user: User) {
    return this.payouts.replace(user.id, dto);
  }

  @Delete(':id')
  @HttpCode(200)
  @ResponseMessage(MSG.deleted)
  async remove(@Param('id') id: string, @CurrentUser() user: User) {
    return orNotFound(await this.payouts.remove(user.id, id));
  }
}
