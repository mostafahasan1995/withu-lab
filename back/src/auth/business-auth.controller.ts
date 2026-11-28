import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { toAppDateTime } from '../common/serialization/app-time';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { UseValidationStyle } from '../common/validation/validation-style.decorator';
import type { User } from '../generated/prisma/client';
import type { AuthContext } from './accounts';
import {
  channelOf,
  CheckCodeDto,
  BusinessLoginDto,
} from './dto/phone-login.dto';
import { CurrentAuth, CurrentUser } from './guards/current-user.decorator';
import { BusinessAuth } from './guards/auth.decorators';
import { PhoneLoginService } from './phone-login.service';
import { TokenService } from './token/token.service';

@ApiTags('Business auth')
@Controller('business')
export class BusinessAuthController {
  constructor(
    private readonly phoneLogin: PhoneLoginService,
    private readonly tokens: TokenService,
  ) {}

  @Post('login')
  @HttpCode(200)
  @UseValidationStyle('errors')
  @ResponseMessage('auth.code_sent')
  login(@Body() dto: BusinessLoginDto) {
    return this.phoneLogin.requestCode(
      'business',
      dto.phone,
      channelOf(dto.type_message),
    );
  }

  @Post('checkCode')
  @HttpCode(202)
  @UseValidationStyle('errors')
  @ResponseMessage('auth.logged_in')
  checkCode(@Body() dto: CheckCodeDto) {
    return this.phoneLogin.checkCode('business', dto.phone, dto.code);
  }

  @Get('logout')
  @BusinessAuth()
  @ResponseMessage('logout')
  async logout(@CurrentAuth() auth: AuthContext): Promise<null> {
    await this.tokens.revoke(auth.claims);
    return null;
  }

  @Get('info_token')
  @BusinessAuth()
  @ResponseMessage('common.ok')
  infoToken(@CurrentAuth() auth: AuthContext, @CurrentUser() user: User) {
    return {
      create_token: toAppDateTime(new Date(auth.claims.iat * 1000)),
      phone: user.phone,
    };
  }
}
