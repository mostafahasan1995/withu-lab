import { Injectable, Logger } from '@nestjs/common';
import { MailMessage, MailSender } from './mail-sender';

/** Dev adapter: logs the email (including the code) instead of sending it. */
@Injectable()
export class LogMailSender implements MailSender {
  private readonly logger = new Logger('Mail');

  send({ to, subject, text }: MailMessage): Promise<void> {
    this.logger.log(`to ${to} | ${subject}: ${text}`);
    return Promise.resolve();
  }
}
