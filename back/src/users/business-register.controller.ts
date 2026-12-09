import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { UseValidationStyle } from '../common/validation/validation-style.decorator';
import { BusinessRegisterService } from './business-register.service';
import { RegisterBusinessDto } from './dto/register-business.dto';

/** Public: the web "service provider" sign-up. */
@ApiTags('Business auth')
@Controller('business')
export class BusinessRegisterController {
  constructor(private readonly registration: BusinessRegisterService) {}

  /**
   * Phone + the code from `business/login` + the profile -> a business account that is
   * logged in: `data` = the account + `access_token`, like `business/checkCode`.
   */
  @Post('register')
  @HttpCode(201)
  @UseValidationStyle('laravel')
  @ResponseMessage('auth.registered')
  register(@Body() dto: RegisterBusinessDto) {
    return this.registration.register(dto);
  }
}
