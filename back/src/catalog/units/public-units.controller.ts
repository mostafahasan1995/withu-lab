import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import { MSG } from '../common/http';
import { OptionalOrdinary } from '../common/optional-ordinary.service';
import { UnitSearchService } from '../search/unit-search.service';
import { SearchQuery } from './unit.dto';
import { UnitReadService } from './unit-read.service';

/** PHP `(bool)` of a query string: "", "0" and a missing value are false. */
const phpBool = (value: unknown): boolean =>
  value !== undefined && value !== '' && value !== '0';

/** Public unit search and detail routes. A logged-in tenant gets favorites and view tracking. */
@Controller()
export class PublicUnitsController {
  constructor(
    private readonly search: UnitSearchService,
    private readonly reads: UnitReadService,
    private readonly ordinary: OptionalOrdinary,
  ) {}

  @Get('displayActiveUnits')
  @ResponseMessage(MSG.displayed)
  async displayActiveUnits(
    @Query() query: SearchQuery,
    @Page() page: PageRequest,
    @Req() request: Request,
  ) {
    return this.search.search(query, page, await this.ordinary.idOf(request));
  }

  @Get('showUnitById/:id')
  @ResponseMessage(MSG.displayed)
  async showUnitById(@Param('id') id: string, @Req() request: Request) {
    await this.reads.assertShowable(id, null);
    return this.reads.show(id, await this.ordinary.idOf(request), true);
  }

  @Get('getUnitCustom/:id')
  @ResponseMessage(MSG.displayed)
  getUnitCustom(
    @Param('id') id: string,
    @Query('server_trans') serverTrans?: string,
  ) {
    return this.reads.custom(id, phpBool(serverTrans));
  }

  @Get('getOneUnitWithRelationsTrans/:id')
  @ResponseMessage(MSG.displayed)
  getOneUnitWithRelationsTrans(@Param('id') id: string) {
    return this.reads.translatedFeatures(id);
  }

  @Get('public/common/getUnitsDistributionWithFilters')
  @ResponseMessage(MSG.displayed)
  distribution(@Query('num_points') numPoints?: string) {
    return this.search.distribution(numPoints);
  }
}
