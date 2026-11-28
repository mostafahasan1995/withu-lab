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
import { MSG, orNotFound } from '../../catalog/common/http';
import {
  MessagedResponse,
  ResponseMessage,
} from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import {
  CheckCouponDto,
  DeleteIdsDto,
  StoreCouponDto,
  UpdateCouponDto,
} from './coupon.dto';
import { CouponService } from './coupon.service';

/** Coupons of the logged-in business user (`business/PriceInterfaceSection/...`). */
@Controller('business/PriceInterfaceSection')
@BusinessAuth()
export class CouponsController {
  constructor(private readonly coupons: CouponService) {}

  @Post('addCoupon')
  @ResponseMessage(MSG.created)
  store(@Body() dto: StoreCouponDto, @CurrentUser() user: User) {
    return this.coupons.store(dto, user.id);
  }

  /** The path `{perPage?}` is ignored; the query `per_page` is used. */
  @Get(['showCouponsForBusiness', 'showCouponsForBusiness/:perPage'])
  @ResponseMessage(MSG.displayed)
  list(@Page() page: PageRequest, @CurrentUser() user: User) {
    return this.coupons.list(page, user.id);
  }

  @Post('updateCoupon/:id')
  @HttpCode(200)
  @ResponseMessage(MSG.updated)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateCouponDto,
    @CurrentUser() user: User,
  ) {
    return orNotFound(await this.coupons.update(dto, id, user.id));
  }

  /** POST used for delete: the body lists the ids. */
  @Post('deleteCoupons')
  @HttpCode(200)
  @ResponseMessage(MSG.deleted)
  async removeMany(@Body() dto: DeleteIdsDto, @CurrentUser() user: User) {
    const count = await this.coupons.removeMany(dto.ids, user.id);
    return orNotFound(count === 0 ? null : count);
  }

  @Get('indexCouponWithFiltersAndSearch')
  @ResponseMessage(MSG.ok)
  filtered(
    @Query() query: Record<string, unknown>,
    @Page() page: PageRequest,
    @CurrentUser() user: User,
  ) {
    return this.coupons.filtered(query, page, user);
  }

  @Get('activeCoupons')
  @ResponseMessage(MSG.ok)
  active(@CurrentUser() user: User) {
    return this.coupons.active(user.id);
  }

  @Delete('coupon/:id')
  @ResponseMessage(MSG.deleted)
  removeOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.coupons.removeOne(id, user.id);
  }
}

/** Always 200: the message tells whether the coupon can be used. */
async function checkAvailable(coupons: CouponService, dto: CheckCouponDto) {
  const available = await coupons.checkAvailable(dto);
  return new MessagedResponse(
    available ? 'Available coupon' : 'Not Available coupon',
    available,
  );
}

@Controller('business/coupon')
@BusinessAuth()
export class BusinessCouponCheckController {
  constructor(private readonly coupons: CouponService) {}

  @Post('checkAvailable')
  @HttpCode(200)
  check(@Body() dto: CheckCouponDto) {
    return checkAvailable(this.coupons, dto);
  }
}

/** Public, like the old route (no auth middleware). */
@Controller('ordinaries/coupon')
export class OrdinaryCouponCheckController {
  constructor(private readonly coupons: CouponService) {}

  @Post('checkAvailable')
  @HttpCode(200)
  check(@Body() dto: CheckCouponDto) {
    return checkAvailable(this.coupons, dto);
  }
}
