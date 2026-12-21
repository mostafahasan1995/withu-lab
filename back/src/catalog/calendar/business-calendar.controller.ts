import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { UseValidationStyle } from '../../common/validation/validation-style.decorator';
import type { User } from '../../generated/prisma/client';
import { localToday } from '../common/app-days';
import { businessCaller } from '../common/caller';
import { notFound, ruleKeyFailure } from '../common/failures';
import { MSG } from '../common/http';
import { UnitAccess } from '../common/unit-access.service';
import {
  UpdateBasePriceDto,
  UpdateCalendarDaysDto,
} from './business-calendar.dto';
import { BusinessCalendarService } from './business-calendar.service';
import { monthDays } from './calendar-days';

/**
 * The business calendar (`business/calendar/*`): the owner's units, a month of one unit (prices,
 * blocked and booked days, the unit's booking settings and discounts) and the changes of its days
 * and base price. Another owner's unit (or an unknown one) is a 404.
 * The minimum / maximum nights and the availability window are saved with
 * `PUT business/unit/updateTimingData/{unit}`, a discount percent with
 * `PUT business/unit/updateLongPriceUnit/{unit}`.
 */
@ApiTags('Business calendar')
@Controller('business/calendar')
@BusinessAuth()
export class BusinessCalendarController {
  constructor(
    private readonly calendar: BusinessCalendarService,
    private readonly access: UnitAccess,
  ) {}

  @Get('units')
  @ResponseMessage(MSG.displayed)
  units(@CurrentUser() user: User) {
    return this.calendar.units(user.id);
  }

  /** `month` = `Y-m` (default: this month in the app time zone). */
  @Get(':unitId')
  @UseValidationStyle('laravel')
  @ResponseMessage(MSG.displayed)
  async month(
    @Param('unitId') unitId: string,
    @CurrentUser() user: User,
    @Query('month') month?: string,
  ) {
    await this.requireOwn(unitId, user);
    const wanted = month ?? localToday().slice(0, 7);
    if (!monthDays(wanted)) {
      throw ruleKeyFailure(
        'month',
        'date_format',
        'The month does not match the format Y-m.',
        { format: 'Y-m' },
      );
    }
    return this.calendar.month(unitId, wanted);
  }

  @Put(':unitId/days')
  @UseValidationStyle('laravel')
  @ResponseMessage(MSG.updated)
  async days(
    @Param('unitId') unitId: string,
    @Body() dto: UpdateCalendarDaysDto,
    @CurrentUser() user: User,
  ) {
    await this.requireOwn(unitId, user);
    return this.calendar.updateDays(unitId, dto);
  }

  @Put(':unitId/base-price')
  @UseValidationStyle('laravel')
  @ResponseMessage(MSG.updated)
  async basePrice(
    @Param('unitId') unitId: string,
    @Body() dto: UpdateBasePriceDto,
    @CurrentUser() user: User,
  ) {
    await this.requireOwn(unitId, user);
    return this.calendar.updateBasePrice(unitId, dto.price);
  }

  private async requireOwn(unitId: string, user: User) {
    if (!(await this.access.owns(unitId, businessCaller(user.id)))) {
      throw notFound();
    }
  }
}
