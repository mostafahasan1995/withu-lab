import { Type } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { MAIL_SENDER, MailMessage } from '../../src/auth/mail/mail-sender';
import { SMS_PROVIDER, SmsMessage } from '../../src/auth/otp/sms-provider';
import { PrismaService } from '../../src/prisma/prisma.service';

/** Messages the app "sent", so tests can read the OTP codes the way a user would. */
export class Outbox {
  sms: SmsMessage[] = [];
  mail: MailMessage[] = [];

  /** The 4-digit code of the latest message to `to`. */
  codeFor(to: string): string {
    const text = [...this.sms, ...this.mail]
      .reverse()
      .find((m) => m.to === to)?.text;
    const code = /\d{4}/.exec(text ?? '')?.[0];
    if (!code) {
      throw new Error(`No code was sent to ${to}`);
    }
    return code;
  }
}

export interface AuthTestApp {
  app: NestExpressApplication;
  prisma: PrismaService;
  outbox: Outbox;
}

/** The real AppModule with SMS and mail captured instead of logged. */
export async function createAuthTestApp(
  controllers: Type[] = [],
): Promise<AuthTestApp> {
  const outbox = new Outbox();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers,
  })
    .overrideProvider(SMS_PROVIDER)
    .useValue({
      send: (message: SmsMessage) => {
        outbox.sms.push(message);
        return Promise.resolve();
      },
    })
    .overrideProvider(MAIL_SENDER)
    .useValue({
      send: (message: MailMessage) => {
        outbox.mail.push(message);
        return Promise.resolve();
      },
    })
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService), outbox };
}

/** A unique Saudi mobile in the form clients send (`05xxxxxxxx`) and as stored. */
export function randomMobile(): { local: string; stored: string } {
  const digits = String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
  return { local: `05${digits}`, stored: `9665${digits}` };
}

export const uniqueEmail = () => `${randomUUID()}@auth-test.example`;

export async function createAdmin(prisma: PrismaService, password: string) {
  return prisma.admin.create({
    data: {
      name: 'Test Admin',
      email: uniqueEmail(),
      password: await hash(password, 4),
    },
  });
}
