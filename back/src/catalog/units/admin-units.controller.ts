import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import { AdminAuth } from '../../auth/guards/auth.decorators';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import { ruleFailure } from '../../common/validation/rule-failure';
import { isUuid } from '../../common/validation/is-uuid';
import { MSG } from '../common/http';
import { UnitSearchService } from '../search/unit-search.service';
import { AcceptUnitDto } from './unit.dto';
import { UnitRoutes } from './unit-routes';

/** `admin/unit/*`: any unit, plus the approval of waiting units. */
@Controller('admin/unit')
@AdminAuth()
export class AdminUnitsController extends UnitRoutes {
  @Inject(UnitSearchService) private readonly search: UnitSearchService;

  /** Accepts or refuses a waiting unit and notifies the owner. */
  @Put('acceptUnit/:id')
  @ResponseMessage(MSG.updated)
  async accept(@Param('id') id: string, @Body() dto: AcceptUnitDto) {
    if (!isUuid(id)) {
      throw ruleFailure('id', 'exists');
    }
    await this.access.require(id, { kind: 'admin' });
    return this.management.accept(id, dto);
  }

  @Get('notAccepted')
  @ResponseMessage(MSG.ok)
  notAccepted(
    @Query() query: Record<string, unknown>,
    @Page() page: PageRequest,
  ) {
    return this.search.notAccepted(query, page);
  }
}
