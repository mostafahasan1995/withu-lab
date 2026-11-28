import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { I18nContext, I18nService } from 'nestjs-i18n';
import { EnvironmentVariables } from '../../config/env.validation';
import { translateOr } from '../../common/i18n/translate-or';
import { MAIL_SENDER } from '../mail/mail-sender';
import type { MailSender } from '../mail/mail-sender';
import { SMS_PROVIDER } from './sms-provider';
import type { SmsProvider } from './sms-provider';

/** Delivers an OTP code by SMS (or WhatsApp) or email, in the request language. */
@Injectable()
export class OtpMessenger {
  constructor(
    @Inject(SMS_PROVIDER) private readonly sms: SmsProvider,
    @Inject(MAIL_SENDER) private readonly mail: MailSender,
    private readonly i18n: I18nService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  sendSms(
    to: string,
    code: string,
    channel: 'sms' | 'whatsapp' = 'sms',
  ): Promise<void> {
    return this.sms.send({
      to,
      channel,
      text: this.text('sms_code', { code }),
    });
  }

  sendMail(to: string, code: string): Promise<void> {
    const minutes = Math.ceil(
      this.config.get('OTP_TTL_SECONDS', { infer: true }) / 60,
    );
    return this.mail.send({
      to,
      subject: this.text('mail_code_subject'),
      text: this.text('mail_code_body', { code, minutes }),
    });
  }

  private text(key: string, args?: Record<string, unknown>): string {
    return translateOr(this.i18n, `auth.${key}`, key, {
      lang: I18nContext.current()?.lang,
      args,
    });
  }
}
