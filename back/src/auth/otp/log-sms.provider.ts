import { Injectable, Logger } from '@nestjs/common';
import { SmsMessage, SmsProvider } from './sms-provider';

/** Dev adapter: logs the message (including the code) instead of sending it. */
@Injectable()
export class LogSmsProvider implements SmsProvider {
  private readonly logger = new Logger('Sms');

  send({ to, text, channel }: SmsMessage): Promise<void> {
    this.logger.log(`[${channel}] to ${to}: ${text}`);
    return Promise.resolve();
  }
}
