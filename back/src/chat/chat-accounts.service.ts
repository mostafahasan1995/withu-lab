import { Injectable } from '@nestjs/common';
import {
  ADMIN_MORPH_TYPE,
  BUSINESS_MORPH_TYPE,
  ORDINARY_MORPH_TYPE,
} from '../common/morph-types';
import { PrismaService } from '../prisma/prisma.service';
import { AccountView } from './chat-presenter';
import { ChatActor } from './chat-actor';

export const accountKey = (actor: ChatActor) => `${actor.type}|${actor.id}`;

type AccountRow = {
  id: string;
  username?: string | null;
  email: string | null;
  phone?: string | null;
  image?: string | null;
  responseDuration: number | null;
};

const view = (row: AccountRow): AccountView => ({
  id: row.id,
  username: row.username ?? null,
  email: row.email,
  phone: row.phone ?? null,
  image: row.image ?? null,
  response_duration: row.responseDuration,
});

/** Loads the accounts behind morph references (`chat_participant_table_*`). */
@Injectable()
export class ChatAccounts {
  constructor(private readonly prisma: PrismaService) {}

  /** Views keyed by `accountKey`; deleted accounts are missing. */
  async load(actors: readonly ChatActor[]): Promise<Map<string, AccountView>> {
    const idsOf = (type: string) => [
      ...new Set(actors.filter((a) => a.type === type).map((a) => a.id)),
    ];
    const where = (type: string) => ({
      id: { in: idsOf(type) },
      deletedAt: null,
    });
    const [users, ordinaries, admins] = await Promise.all([
      this.prisma.user.findMany({ where: where(BUSINESS_MORPH_TYPE) }),
      this.prisma.userOrdinary.findMany({ where: where(ORDINARY_MORPH_TYPE) }),
      this.prisma.admin.findMany({
        where: { id: { in: idsOf(ADMIN_MORPH_TYPE) } },
      }),
    ]);
    const views = new Map<string, AccountView>();
    const add = (type: string, rows: AccountRow[]) =>
      rows.forEach((row) =>
        views.set(accountKey({ type, id: row.id }), view(row)),
      );
    add(BUSINESS_MORPH_TYPE, users);
    add(ORDINARY_MORPH_TYPE, ordinaries);
    add(ADMIN_MORPH_TYPE, admins);
    return views;
  }

  /** Stores the average reply time on the account (seconds, rounded up). */
  async setResponseDuration(
    actor: ChatActor,
    seconds: number,
    db: Pick<PrismaService, 'user' | 'userOrdinary' | 'admin'> = this.prisma,
  ): Promise<void> {
    const data = { responseDuration: seconds };
    const where = { id: actor.id };
    if (actor.type === BUSINESS_MORPH_TYPE) {
      await db.user.update({ where, data });
    } else if (actor.type === ORDINARY_MORPH_TYPE) {
      await db.userOrdinary.update({ where, data });
    } else {
      await db.admin.update({ where, data });
    }
  }
}
