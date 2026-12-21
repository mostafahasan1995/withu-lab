import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import type { AuthContext } from '../../auth/accounts';
import { AdminAuth, BusinessAuth } from '../../auth/guards/auth.decorators';
import {
  CurrentAuth,
  CurrentUser,
} from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import { notFound } from '../common/failures';
import { filterText, MSG, orNotFound } from '../common/http';
import { UnitAccess } from '../common/unit-access.service';
import { callerOf } from '../common/uploads';
import { UpdateUnitPriceDto } from './price.dto';
import { PriceService } from './price.service';

/** Unit price routes both actors use (`PriceInterfaceSection/showUnitPrice|updateUnitPrice`). */
abstract class PriceRoutes {
  @Inject(PriceService) protected readonly prices: PriceService;
  @Inject(UnitAccess) protected readonly access: UnitAccess;

  @Get('showUnitPrice/:id')
  @ResponseMessage(MSG.displayed)
  async show(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    await this.assertReachable(id, auth);
    return orNotFound(await this.prices.show(id));
  }

  @Post('updateUnitPrice/:id')
  @HttpCode(200)
  @ResponseMessage(MSG.updated)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUnitPriceDto,
    @CurrentAuth() auth: AuthContext,
  ) {
    await this.assertReachable(id, auth);
    return orNotFound(await this.prices.update(id, dto));
  }

  /** A business user reaches only the units of their own properties; another's unit is 404 like an unknown one. */
  private async assertReachable(unitId: string, auth: AuthContext) {
    if (!(await this.access.owns(unitId, callerOf(auth)))) {
      throw notFound();
    }
  }
}

@Controller('business/PriceInterfaceSection')
@BusinessAuth()
export class BusinessPricesController extends PriceRoutes {
  /** `search`: part of the property name; `sort=oldest`: oldest properties first (else newest). */
  @Get('displayAllUnitsWithPrice')
  @ResponseMessage(MSG.displayed)
  list(
    @Page() page: PageRequest,
    @CurrentUser() user: User,
    @Query('search') search?: string,
    @Query('sort') sort?: string,
  ) {
    return this.prices.ownerList(page, user.id, {
      search: filterText(search),
      oldest: sort === 'oldest',
    });
  }
}

@Controller('admin/PriceInterfaceSection')
@AdminAuth()
export class AdminPricesController extends PriceRoutes {
  @Get('indexUnitPrices')
  @ResponseMessage(MSG.displayed)
  list(@Page() page: PageRequest, @Query('name') name?: string) {
    return this.prices.adminList(page, filterText(name));
  }
}
