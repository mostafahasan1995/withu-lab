import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import { TokenService } from '../../src/auth/token/token.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { createActor, TestActor } from '../infra/actor-headers';

export { createActor };
export type { TestActor };

export interface Account extends TestActor {
  id: string;
}

const phone = () =>
  `9665${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

/** A tenant account with a real token. */
export async function createOrdinary(
  app: NestExpressApplication,
  username = 'Cms Social Tenant',
): Promise<Account> {
  const prisma = app.get(PrismaService);
  const { id } = await prisma.userOrdinary.create({
    data: {
      phone: phone(),
      username,
      email: `${randomUUID()}@cms-test.example`,
    },
  });
  const { access_token } = await app.get(TokenService).issue('ordinary', id);
  return {
    id,
    headers: { Authorization: `Bearer ${access_token}` },
    remove: async () => {
      await prisma.userOrdinary.delete({ where: { id } });
    },
  };
}

/** A business account (lessor) that also exposes its id. */
export async function createLessor(
  app: NestExpressApplication,
): Promise<Account> {
  const prisma = app.get(PrismaService);
  const { id } = await prisma.user.create({
    data: { phone: phone(), username: 'Cms Social Lessor' },
  });
  const { access_token } = await app.get(TokenService).issue('business', id);
  return {
    id,
    headers: { Authorization: `Bearer ${access_token}` },
    remove: async () => {
      await prisma.user.delete({ where: { id } });
    },
  };
}
