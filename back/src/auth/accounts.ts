import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { Actor } from './actor';
import { TokenClaims } from './token/token.service';

type Account = NonNullable<Awaited<ReturnType<typeof findAccount>>>;

/** Set on the request by the auth guard. */
export interface AuthContext {
  actor: Actor;
  /** The account row (`users`, `user_ordinaries`, `admins` or `employees`). */
  user: Account;
  claims: TokenClaims;
}

export type AuthRequest = Request & { auth?: AuthContext };

/** Loads the active account of a token. Soft-deleted accounts are not found. */
export function findAccount(prisma: PrismaService, actor: Actor, id: string) {
  switch (actor) {
    case 'business':
      return prisma.user.findFirst({ where: { id, deletedAt: null } });
    case 'ordinary':
      return prisma.userOrdinary.findFirst({ where: { id, deletedAt: null } });
    case 'admin':
      return prisma.admin.findUnique({ where: { id } });
    case 'employee':
      return prisma.employee.findUnique({ where: { id } });
  }
}
