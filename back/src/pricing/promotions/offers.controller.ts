import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { AdminAuth, BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { MSG, orNotFound } from '../../catalog/common/http';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import { UseValidationStyle } from '../../common/validation/validation-style.decorator';
import type { User } from '../../generated/prisma/client';
import { DeleteIdsDto } from './coupon.dto';
import { StoreOfferDto, UpdateOfferDto } from './offer.dto';
import { OfferService } from './offer.service';

/** Offers of the logged-in business user (`business/PriceInterfaceSection/...`). */
@Controller('business/PriceInterfaceSection')
@BusinessAuth()
export class OffersController {
  constructor(private readonly offers: OfferService) {}

  /** The path `{perPage?}` is the page size; without it every offer is listed. */
  @Get(['indexOffers', 'indexOffers/:perPage'])
  @ResponseMessage(MSG.displayed)
  index(
    @Param('perPage') perPage: string | undefined,
    @Page() page: PageRequest,
    @CurrentUser() user: User,
  ) {
    return this.offers.index(perPage, page, user.id);
  }

  @Post('addOffer')
  @UseValidationStyle('laravel')
  @ResponseMessage(MSG.created)
  add(@Body() dto: StoreOfferDto, @CurrentUser() user: User) {
    return this.offers.add(dto, user.id);
  }

  @Post('updateOffer/:id')
  @HttpCode(200)
  @UseValidationStyle('laravel')
  @ResponseMessage(MSG.updated)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateOfferDto,
    @CurrentUser() user: User,
  ) {
    return orNotFound(await this.offers.update(dto, id, user.id));
  }

  /** POST used for delete: the body lists the ids. */
  @Post('deleteOffers')
  @HttpCode(200)
  @ResponseMessage(MSG.deleted)
  async removeMany(@Body() dto: DeleteIdsDto, @CurrentUser() user: User) {
    const count = await this.offers.removeMany(dto.ids, user.id);
    return orNotFound(count === 0 ? null : count);
  }

  @Get('getUnitsForBusiness')
  @ResponseMessage(MSG.displayed)
  units(@CurrentUser() user: User) {
    return this.offers.unitsOf(user.id);
  }

  @Get('indexOfferWithFiltersAndSearch')
  @ResponseMessage(MSG.ok)
  filtered(
    @Query() query: Record<string, unknown>,
    @Page() page: PageRequest,
    @CurrentUser() user: User,
  ) {
    return this.offers.filtered(query, page, user.id);
  }
}

@Controller('admin/PriceInterfaceSection')
@AdminAuth()
export class AdminOffersController {
  constructor(private readonly offers: OfferService) {}

  /** Units of the business user `{id}`; no id or an unknown one is 404. */
  @Get(['getUnitsForBusiness', 'getUnitsForBusiness/:id'])
  @ResponseMessage(MSG.displayed)
  async units(@Param('id') id?: string) {
    const known = id ? await this.offers.userExists(id) : false;
    return orNotFound(known && id ? await this.offers.unitsOf(id) : null);
  }
}
