import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import {
  InsurancePlanDto,
  InsurancePlanUpdateDto,
} from '../insurance/insurance.dto';
import { InsuranceService } from '../insurance/insurance.service';
import { DiscountDto, DiscountUpdateDto, RewardDto } from './adjustment.dto';
import { DiscountsService } from './discounts.service';
import { RewardsService } from './rewards.service';

const DONE = 'The operation was successful.';

/** Rewards, discounts and social insurance plans: the same four routes for each. */
@Controller('business/humanResourcesSection')
@BusinessAuth()
export class AdjustmentsController {
  constructor(
    private readonly rewards: RewardsService,
    private readonly discounts: DiscountsService,
    private readonly insurance: InsuranceService,
  ) {}

  @Post('reward')
  @ResponseMessage('Data created successfully')
  createReward(@CurrentUser() user: User, @Body() dto: RewardDto) {
    return this.rewards.create(user.id, dto);
  }

  @Get('reward')
  @ResponseMessage('Data displayed successfully')
  listRewards(
    @CurrentUser() user: User,
    @Page() page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.rewards.list(user.id, page, search || undefined);
  }

  @Put('reward/:id')
  @ResponseMessage(DONE)
  updateReward(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: RewardDto,
  ) {
    return this.rewards.update(user.id, id, dto);
  }

  @Delete('reward/:id')
  @ResponseMessage(DONE)
  removeReward(@CurrentUser() user: User, @Param('id') id: string) {
    return this.rewards.remove(user.id, id);
  }

  @Post('socialInsurance')
  @ResponseMessage('Data created successfully')
  createPlan(@CurrentUser() user: User, @Body() dto: InsurancePlanDto) {
    return this.insurance.create(user.id, dto);
  }

  @Get('socialInsurance')
  @ResponseMessage('Data displayed successfully')
  listPlans(
    @CurrentUser() user: User,
    @Page() page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.insurance.list(user.id, page, search || undefined);
  }

  @Put('socialInsurance/:id')
  @ResponseMessage(DONE)
  updatePlan(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: InsurancePlanUpdateDto,
  ) {
    return this.insurance.update(user.id, id, dto);
  }

  @Delete('socialInsurance/:id')
  @ResponseMessage(DONE)
  removePlan(@CurrentUser() user: User, @Param('id') id: string) {
    return this.insurance.remove(user.id, id);
  }

  @Post('discount')
  @ResponseMessage('Data created successfully')
  createDiscount(@CurrentUser() user: User, @Body() dto: DiscountDto) {
    return this.discounts.create(user.id, dto);
  }

  @Get('discount')
  @ResponseMessage('Data displayed successfully')
  listDiscounts(
    @CurrentUser() user: User,
    @Page() page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.discounts.list(user.id, page, search || undefined);
  }

  @Put('discount/:id')
  @ResponseMessage(DONE)
  updateDiscount(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: DiscountUpdateDto,
  ) {
    return this.discounts.update(user.id, id, dto);
  }

  @Delete('discount/:id')
  @ResponseMessage(DONE)
  removeDiscount(@CurrentUser() user: User, @Param('id') id: string) {
    return this.discounts.remove(user.id, id);
  }
}
