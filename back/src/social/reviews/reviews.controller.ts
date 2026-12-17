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
import {
  AddUnitReviewDto,
  BusinessReviewDto,
  StayReviewDto,
} from './review.dto';
import { StayReviewsService } from './stay-reviews.service';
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
    private readonly stayReviews: StayReviewsService,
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

  /**
   * «قيّم إقامتك»: the guest rates one of their finished bookings, the unit and the host together
   * (once per booking). 404 not the caller's, 422 not finished, 409 already reviewed.
   */
  @Post('ordinaries/reservation/:id/review')
  @OrdinaryAuth()
  @UseValidationStyle('laravel')
  @ResponseMessage('Data created successfully')
  reviewStay(
    @CurrentUser() tenant: UserOrdinary,
    @Param('id') id: string,
    @Body() dto: StayReviewDto,
  ) {
    return this.stayReviews.review(tenant.id, id, dto);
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
