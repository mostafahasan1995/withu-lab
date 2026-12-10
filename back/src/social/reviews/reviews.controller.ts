import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { BusinessAuth, OrdinaryAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ProblemOnErrorInterceptor } from '../../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import { UseValidationStyle } from '../../common/validation/validation-style.decorator';
import type { User, UserOrdinary } from '../../generated/prisma/client';
import { BusinessReviewsService } from './business-reviews.service';
import { AddUnitReviewDto, BusinessReviewDto } from './review.dto';
import {
  type OwnerReviewQuery,
  UnitReviewsService,
} from './unit-reviews.service';

@Controller()
@UseInterceptors(ProblemOnErrorInterceptor)
export class ReviewsController {
  constructor(
    private readonly unitReviews: UnitReviewsService,
    private readonly businessReviews: BusinessReviewsService,
  ) {}

  @Get('unitReviews')
  @ResponseMessage('Data displayed successfully')
  publicList(@Page() page: PageRequest, @Query('unit_id') unitId?: string) {
    return this.unitReviews.publicList(page, unitId);
  }

  @Get('business/review/unitWithFiltersAndSearch')
  @BusinessAuth()
  @ResponseMessage('Data displayed successfully')
  ownerList(
    @CurrentUser() owner: User,
    @Page() page: PageRequest,
    @Query() query: OwnerReviewQuery,
  ) {
    return this.unitReviews.ownerList(owner.id, page, query);
  }

  @Get('business/my_reviews')
  @BusinessAuth()
  @ResponseMessage('ok')
  myReviews(@CurrentUser() owner: User) {
    return this.businessReviews.forLessor(owner.id);
  }

  @Post('ordinaries/review/add')
  @OrdinaryAuth()
  @UseValidationStyle('laravel')
  @ResponseMessage('Data created successfully')
  add(@CurrentUser() tenant: UserOrdinary, @Body() dto: AddUnitReviewDto) {
    return this.unitReviews.add(tenant.id, dto);
  }

  @Delete('ordinaries/review/:id')
  @OrdinaryAuth()
  @ResponseMessage('Data deleted successfully')
  remove(@CurrentUser() tenant: UserOrdinary, @Param('id') id: string) {
    return this.unitReviews.remove(tenant.id, id);
  }

  @Get('ordinaries/review')
  @OrdinaryAuth()
  @ResponseMessage('Data displayed successfully')
  tenantList(
    @CurrentUser() tenant: UserOrdinary,
    @Page() page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.unitReviews.tenantList(tenant.id, page, search);
  }

  @Post('ordinaries/business_review')
  @OrdinaryAuth()
  @ResponseMessage('Data created successfully')
  reviewBusiness(
    @CurrentUser() tenant: UserOrdinary,
    @Body() dto: BusinessReviewDto,
  ) {
    return this.businessReviews.upsert(tenant.id, dto);
  }
}
