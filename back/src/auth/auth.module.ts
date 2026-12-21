import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { LogMailSender } from './mail/log-mail.sender';
import { MAIL_SENDER } from './mail/mail-sender';
import { BusinessAuthController } from './business-auth.controller';
import { OrdinaryAuthController } from './ordinary-auth.controller';
import { OrdinaryEmailAuthService } from './ordinary-email-auth.service';
import { LogSmsProvider } from './otp/log-sms.provider';
import { OtpMessenger } from './otp/otp-messenger';
import { OtpService } from './otp/otp.service';
import { SMS_PROVIDER } from './otp/sms-provider';
import { PhoneLoginService } from './phone-login.service';
import {
  AdminAuthController,
  EmployeeAuthController,
} from './staff-auth.controller';
import { StaffAuthService } from './staff-auth.service';
import { TokenService } from './token/token.service';

/**
 * Logins and tokens for the four actors. Global so every module can use the auth
 * decorators (they need `TokenService`) and the OTP helpers.
 * The SMS and mail providers are the log adapters until real ones are chosen.
 */
@Global()
@Module({
  // Secrets are passed per actor on every sign and verify call.
  imports: [JwtModule.register({})],
  controllers: [
    BusinessAuthController,
    OrdinaryAuthController,
    AdminAuthController,
    EmployeeAuthController,
  ],
  providers: [
    TokenService,
    OtpService,
    OtpMessenger,
    PhoneLoginService,
    OrdinaryEmailAuthService,
    StaffAuthService,
    { provide: SMS_PROVIDER, useClass: LogSmsProvider },
    { provide: MAIL_SENDER, useClass: LogMailSender },
  ],
  exports: [TokenService, OtpService, OtpMessenger, PhoneLoginService],
})
export class AuthModule {}
