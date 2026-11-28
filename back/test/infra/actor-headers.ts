import { hash } from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import { TokenService } from '../../src/auth/token/token.service';
import { PrismaService } from '../../src/prisma/prisma.service';

export interface TestActor {
  /** Id of the admin or business user row. */
  id: string;
  headers: Record<string, string>;
  remove: () => Promise<void>;
}

/** Creates an admin or business account and a real token for it. */
export async function createActor(
  app: NestExpressApplication,
  actor: 'admin' | 'business',
): Promise<TestActor> {
  const prisma = app.get(PrismaService);
  const tokens = app.get(TokenService);
  const id =
    actor === 'admin'
      ? (
          await prisma.admin.create({
            data: {
              name: 'Infra Test Admin',
              email: `${randomUUID()}@infra-test.example`,
              password: await hash('secret', 4),
            },
          })
        ).id
      : (
          await prisma.user.create({
            data: {
              phone: `9665${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`,
              username: 'Infra Test',
            },
          })
        ).id;
  const { access_token } = await tokens.issue(actor, id);
  return {
    id,
    headers: { Authorization: `Bearer ${access_token}` },
    remove: async () => {
      if (actor === 'admin') {
        await prisma.admin.delete({ where: { id } });
      } else {
        await prisma.user.delete({ where: { id } });
      }
    },
  };
}
