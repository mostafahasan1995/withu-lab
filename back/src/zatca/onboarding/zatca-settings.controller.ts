import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import type { User } from '../../generated/prisma/client';
import { ComplianceCsidDto } from './dto/compliance-csid.dto';
import { ZatcaOnboardingService } from './zatca-onboarding.service';

/** ZATCA Phase 2 onboarding of the signed-in business (new routes, the old API had none). */
@ApiTags('ZATCA')
@Controller('business/ERP/zatca')
@BusinessAuth()
export class ZatcaSettingsController {
  constructor(private readonly onboarding: ZatcaOnboardingService) {}

  @Get('settings')
  @ResponseMessage('ok')
  status(@CurrentUser() user: User) {
    return this.onboarding.status(user.id);
  }

  @Post('compliance-csid')
  @HttpCode(200)
  @ResponseMessage('zatca.compliance_csid_issued')
  complianceCsid(@CurrentUser() user: User, @Body() dto: ComplianceCsidDto) {
    return this.onboarding.requestComplianceCsid(user, dto);
  }

  @Post('production-csid')
  @HttpCode(200)
  @ResponseMessage('zatca.production_csid_issued')
  productionCsid(@CurrentUser() user: User) {
    return this.onboarding.requestProductionCsid(user);
  }
}
