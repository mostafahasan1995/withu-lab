import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ChatActor } from './chat-actor';
import { accountKey, ChatAccounts } from './chat-accounts.service';
import { ChatContext, NO_ACCOUNT } from './chat-presenter';

/** Loads what the chat JSON needs for a set of chats, in a fixed number of queries. */
@Injectable()
export class ChatLoader {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: ChatAccounts,
  ) {}

  async contexts(
    chatIds: string[],
    viewer: ChatActor,
  ): Promise<Map<string, ChatContext>> {
    const inChats = { chatId: { in: chatIds }, deletedAt: null };
    const [chats, lastMessages, unread, unitChats] = await Promise.all([
      this.prisma.chat.findMany({
        where: { id: { in: chatIds } },
        include: {
          participants: {
            where: { deletedAt: null },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          },
        },
      }),
      this.prisma.message.findMany({
        where: inChats,
        orderBy: [{ chatId: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
        distinct: ['chatId'],
      }),
      this.prisma.message.groupBy({
        by: ['chatId'],
        where: { ...inChats, isRead: false, senderId: { not: viewer.id } },
        _count: { _all: true },
      }),
      this.prisma.unitsChat.findMany({
        where: { chatId: { in: chatIds } },
        include: { unit: true, reservationPrice: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
    ]);

    const lastOf = new Map(lastMessages.map((m) => [m.chatId, m]));
    const unreadOf = new Map(unread.map((r) => [r.chatId, r._count._all]));
    const accounts = await this.accounts.load([
      ...chats.flatMap((chat) =>
        chat.participants.map((p) => ({
          type: p.participantType,
          id: p.participantId,
        })),
      ),
      ...lastMessages.map((m) => ({ type: m.senderType, id: m.senderId })),
    ]);

    return new Map(
      chats.map((chat) => {
        const lastMessage = lastOf.get(chat.id) ?? null;
        return [
          chat.id,
          {
            chat,
            unreadCount: unreadOf.get(chat.id) ?? 0,
            lastMessage,
            unitChats: unitChats.filter((row) => row.chatId === chat.id),
            participants: chat.participants.map(
              (p) =>
                accounts.get(
                  accountKey({ type: p.participantType, id: p.participantId }),
                ) ?? NO_ACCOUNT,
            ),
            sender: lastMessage
              ? (accounts.get(
                  accountKey({
                    type: lastMessage.senderType,
                    id: lastMessage.senderId,
                  }),
                ) ?? null)
              : null,
          },
        ];
      }),
    );
  }
}
