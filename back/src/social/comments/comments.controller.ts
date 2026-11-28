import { Body, Controller, Get, Post, UseInterceptors } from '@nestjs/common';
import { OrdinaryAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ProblemOnErrorInterceptor } from '../../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { UseValidationStyle } from '../../common/validation/validation-style.decorator';
import type { UserOrdinary } from '../../generated/prisma/client';
import { ExperienceCommentDto, UnitCommentDto } from './comment.dto';
import { CommentsService } from './comments.service';

@Controller('ordinaries')
@OrdinaryAuth()
@UseInterceptors(ProblemOnErrorInterceptor)
export class CommentsController {
  constructor(private readonly service: CommentsService) {}

  @Post('storeComment')
  @UseValidationStyle('laravel')
  @ResponseMessage('Data created successfully')
  store(@CurrentUser() tenant: UserOrdinary, @Body() dto: UnitCommentDto) {
    return this.service.addToUnit(tenant.id, dto);
  }

  @Get('getAllComments')
  @ResponseMessage('Data displayed successfully')
  all() {
    return this.service.all();
  }

  @Post('addCommentToExcitingExperience')
  @ResponseMessage('Data created successfully')
  addToExperience(
    @CurrentUser() tenant: UserOrdinary,
    @Body() dto: ExperienceCommentDto,
  ) {
    return this.service.addToExperience(tenant.id, dto);
  }
}
