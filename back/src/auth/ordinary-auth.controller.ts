import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { toAppDateTime } from '../common/serialization/app-time';
import { UseValidationStyle } from '../common/validation/validation-style.decorator';
import type { UserOrdinary } from '../generated/prisma/client';
import { diffForHumans } from '../users/diff-for-humans';
import type { AuthContext } from './accounts';
import {
  CheckCodeEmailDto,
  LoginEmailDto,
  LoginOldEmailDto,
  SavePasswordDto,
} from './dto/ordinary-email.dto';
import {
  channelOf,
  CheckCodeDto,
  OrdinaryLoginDto,
} from './dto/phone-login.dto';
import { OrdinaryAuth } from './guards/auth.decorators';
import { CurrentAuth, CurrentUser } from './guards/current-user.decorator';
import { OrdinaryEmailAuthService } from './ordinary-email-auth.service';
import { PhoneLoginService } from './phone-login.service';
import { TokenService } from './token/token.service';

@ApiTags('Ordinary auth')
@Controller('ordinaries')
export class OrdinaryAuthController {
  constructor(
    private readonly phoneLogin: PhoneLoginService,
    private readonly emailAuth: OrdinaryEmailAuthService,
    private readonly tokens: TokenService,
  ) {}

  @Post('login')
  @HttpCode(200)
  @UseValidationStyle('errors')
  @ResponseMessage('auth.code_sent')
  async login(@Body() dto: OrdinaryLoginDto) {
    const phone = await this.phoneLogin.requestCode(
      'ordinary',
      dto.phone,
      channelOf(dto.type_message),
    );
    return { phone };
  }

  @Post('checkCode')
  @HttpCode(202)
  @UseValidationStyle('errors')
  @ResponseMessage('auth.logged_in')
  checkCode(@Body() dto: CheckCodeDto) {
    return this.phoneLogin.checkCode('ordinary', dto.phone, dto.code);
  }

  @Post('loginWithEmail')
  @HttpCode(202)
  @ResponseMessage('auth.email_code_sent')
  loginWithEmail(@Body() dto: LoginEmailDto) {
    return this.emailAuth.requestCode(dto.email);
  }

  @Post('checkCodeEmail')
  @HttpCode(200)
  @ResponseMessage('auth.code_correct')
  checkCodeEmail(@Body() dto: CheckCodeEmailDto) {
    return this.emailAuth.checkCode(dto);
  }

  @Post('saveLoginPassword')
  @HttpCode(200)
  @ResponseMessage('auth.operation_done')
  saveLoginPassword(@Body() dto: SavePasswordDto) {
    return this.emailAuth.savePassword(dto);
  }

  @Post('loginOldEmail')
  @HttpCode(202)
  @ResponseMessage('auth.logged_in')
  loginOldEmail(@Body() dto: LoginOldEmailDto) {
    return this.emailAuth.login(dto);
  }

  @Get('logout')
  @OrdinaryAuth()
  @ResponseMessage('logout')
  async logout(@CurrentAuth() auth: AuthContext): Promise<null> {
    await this.tokens.revoke(auth.claims);
    return null;
  }

  @Get('info_token')
  @OrdinaryAuth()
  @ResponseMessage('common.ok')
  infoToken(
    @CurrentAuth() auth: AuthContext,
    @CurrentUser() user: UserOrdinary,
  ) {
    return {
      create_token: toAppDateTime(new Date(auth.claims.iat * 1000)),
      last_update_password: diffForHumans(user.lastUpdatePassword),
      phone: user.phone,
    };
  }
}
