import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { MSG } from '../../catalog/common/http';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import type { User } from '../../generated/prisma/client';
import { TermsDto } from './terms.dto';
import { TermsService } from './terms.service';

/** Terms of any lessor, for the booking screen (no login). */
@Controller('terms')
export class PublicTermsController {
  constructor(private readonly terms: TermsService) {}

  @Get(':businessId')
  @ResponseMessage(MSG.ok)
  show(@Param('businessId') businessId: string) {
    return this.terms.show(businessId);
  }
}

@Controller('business/terms')
@BusinessAuth()
export class BusinessTermsController {
  constructor(private readonly terms: TermsService) {}

  @Post()
  @ResponseMessage(MSG.created)
  save(@Body() dto: TermsDto, @CurrentUser() user: User) {
    return this.terms.save(user.id, dto);
  }

  @Get()
  @ResponseMessage(MSG.ok)
  show(@CurrentUser() user: User) {
    return this.terms.show(user.id);
  }
}
