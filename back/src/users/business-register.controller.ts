import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BusinessAuth } from '../auth/guards/auth.decorators';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { UseValidationStyle } from '../common/validation/validation-style.decorator';
import type { User } from '../generated/prisma/client';
import { BusinessRegisterService } from './business-register.service';
import {
  CompleteBusinessProfileDto,
  RegisterBusinessDto,
} from './dto/register-business.dto';

/** The web "service provider" sign-up. */
@ApiTags('Business auth')
@Controller('business')
export class BusinessRegisterController {
  constructor(private readonly registration: BusinessRegisterService) {}

  /**
   * Public. Phone + the code from `business/login` + the profile -> a business account that is
   * logged in: `data` = the account + `access_token`, like `business/checkCode`.
   */
  @Post('register')
  @HttpCode(201)
  @UseValidationStyle('laravel')
  @ResponseMessage('auth.registered')
  register(@Body() dto: RegisterBusinessDto) {
    return this.registration.register(dto);
  }

  /**
   * Business token. The same profile for an account that logged in with `business/checkCode`
   * and has none yet (code first, then profile): `data` = the account.
   */
  @Post('register/profile')
  @HttpCode(200)
  @BusinessAuth()
  @UseValidationStyle('laravel')
  @ResponseMessage('auth.registered')
  completeProfile(
    @CurrentUser() user: User,
    @Body() dto: CompleteBusinessProfileDto,
  ) {
    return this.registration.completeProfile(user.id, dto);
  }
}
