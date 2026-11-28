// Must come first: the app reads the storage folder from the environment when AppModule loads.
import { storageDir } from '../infra/storage-env';
import { hash } from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { TokenService } from '../../src/auth/token/token.service';
import {
  ADMIN_MORPH_TYPE,
  BUSINESS_MORPH_TYPE,
  ORDINARY_MORPH_TYPE,
} from '../../src/common/morph-types';
import { FakeRealtimePublisher } from '../../src/infra/realtime';
import { REALTIME_PUBLISHER } from '../../src/infra/realtime';
import { PrismaService } from '../../src/prisma/prisma.service';

export interface Person {
  id: string;
  type: string;
  headers: Record<string, string>;
}

export interface ChatFixture {
  app: NestExpressApplication;
  prisma: PrismaService;
  publisher: FakeRealtimePublisher;
  owner: Person;
  tenant: Person;
  outsider: Person;
  admin: Person;
  unitId: string;
  /** A fresh, anonymous price quote that expires in 30 minutes. */
  newQuote: (details?: Record<string, unknown>) => Promise<string>;
  close: () => Promise<void>;
}

const phone = () =>
  `9665${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

export async function startChatFixture(): Promise<ChatFixture> {
  const publisher = new FakeRealtimePublisher();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(REALTIME_PUBLISHER)
    .useValue(publisher)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  const prisma = app.get(PrismaService);
  const quotes: string[] = [];
  const tokens = app.get(TokenService);
  const person = async (
    actor: 'business' | 'ordinary' | 'admin',
    id: string,
    type: string,
  ): Promise<Person> => ({
    id,
    type,
    headers: {
      Authorization: `Bearer ${(await tokens.issue(actor, id)).access_token}`,
      lang: 'en',
    },
  });

  const ownerRow = await prisma.user.create({
    data: { phone: phone(), username: 'Chat Owner', email: 'owner@chat.test' },
  });
  const tenantRow = await prisma.userOrdinary.create({
    data: { username: 'Chat Tenant', email: `${randomUUID()}@chat.test` },
  });
  const outsiderRow = await prisma.userOrdinary.create({
    data: { username: 'Chat Outsider', email: `${randomUUID()}@chat.test` },
  });
  const adminRow = await prisma.admin.create({
    data: {
      name: 'Chat Admin',
      email: `${randomUUID()}@chat.test`,
      password: await hash('secret', 4),
    },
  });
  const property = await prisma.property.create({
    data: { name: 'Chat Property', userId: ownerRow.id },
  });
  const unit = await prisma.unit.create({
    data: {
      propertyId: property.id,
      title: 'Chat Unit',
      description: 'A sunny chat unit',
      reservationType: 'auto',
    },
  });

  return {
    app,
    prisma,
    publisher,
    owner: await person('business', ownerRow.id, BUSINESS_MORPH_TYPE),
    tenant: await person('ordinary', tenantRow.id, ORDINARY_MORPH_TYPE),
    outsider: await person('ordinary', outsiderRow.id, ORDINARY_MORPH_TYPE),
    admin: await person('admin', adminRow.id, ADMIN_MORPH_TYPE),
    unitId: unit.id,
    newQuote: async (details = {}) => {
      const quote = await prisma.reservationPrice.create({
        data: {
          priceDetails: {
            from: '2030-05-01',
            to: '2030-05-03',
            details_unit_prices: [{ unit_id: unit.id }],
            ...details,
          },
          expiresAt: new Date(Date.now() + 30 * 60_000),
        },
      });
      quotes.push(quote.id);
      return quote.id;
    },
    close: async () => {
      const accounts = [ownerRow.id, tenantRow.id, outsiderRow.id, adminRow.id];
      const chats = await prisma.chatParticipant.findMany({
        where: { participantId: { in: accounts } },
        select: { chatId: true },
      });
      const chatIds = chats.flatMap((row) => (row.chatId ? [row.chatId] : []));
      await prisma.unitsChat.deleteMany({ where: { unitId: unit.id } });
      await prisma.message.deleteMany({ where: { chatId: { in: chatIds } } });
      await prisma.chatParticipant.deleteMany({
        where: { chatId: { in: chatIds } },
      });
      await prisma.chat.deleteMany({ where: { id: { in: chatIds } } });
      await prisma.reservationPrice.deleteMany({
        where: { id: { in: quotes } },
      });
      await prisma.responseDuration.deleteMany({
        where: { participantId: { in: accounts } },
      });
      await prisma.unit.delete({ where: { id: unit.id } });
      await prisma.property.delete({ where: { id: property.id } });
      await prisma.user.delete({ where: { id: ownerRow.id } });
      await prisma.userOrdinary.deleteMany({
        where: { id: { in: [tenantRow.id, outsiderRow.id] } },
      });
      await prisma.admin.delete({ where: { id: adminRow.id } });
      await app.close();
      rmSync(storageDir, { recursive: true, force: true });
    },
  };
}

/** Creates a chat between the owner and the tenant (and optionally the admin) with the given messages. */
export async function seedChat(
  f: ChatFixture,
  members: Person[],
  messages: { from: Person; text: string }[] = [],
): Promise<string> {
  const chat = await f.prisma.chat.create({
    data: {
      participants: {
        create: members.map((m) => ({
          participantId: m.id,
          participantType: m.type,
        })),
      },
    },
  });
  for (const [index, m] of messages.entries()) {
    await f.prisma.message.create({
      data: {
        chatId: chat.id,
        message: m.text,
        senderId: m.from.id,
        senderType: m.from.type,
        createdAt: new Date(Date.now() - (messages.length - index) * 60_000),
      },
    });
  }
  return chat.id;
}
