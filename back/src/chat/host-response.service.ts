import { Injectable } from '@nestjs/common';
import {
  BUSINESS_MORPH_TYPE,
  ORDINARY_MORPH_TYPE,
} from '../common/morph-types';
import { PrismaService } from '../prisma/prisma.service';
import {
  type Conversation,
  type HostResponse,
  hostResponseOf,
  windowStart,
} from './host-response';

/** Loads a host's chats of the window and computes their response rate and time (host-response.ts). */
@Injectable()
export class HostResponseService {
  constructor(private readonly prisma: PrismaService) {}

  /** Response rate and time of the business account `hostId` (both null with too few chats). */
  async of(hostId: string, now = new Date()): Promise<HostResponse> {
    return hostResponseOf(await this.conversations(hostId, now), now);
  }

  /** One conversation per chat of the host in which a guest wrote during the window. */
  async conversations(hostId: string, now: Date): Promise<Conversation[]> {
    const since = windowStart(now);
    const host = { senderType: BUSINESS_MORPH_TYPE, senderId: hostId };
    const chats = await this.prisma.chat.findMany({
      where: {
        deletedAt: null,
        participants: {
          some: {
            participantType: BUSINESS_MORPH_TYPE,
            participantId: hostId,
            deletedAt: null,
          },
        },
        messages: {
          some: {
            senderType: ORDINARY_MORPH_TYPE,
            deletedAt: null,
            createdAt: { gte: since },
          },
        },
      },
      select: {
        messages: {
          where: {
            deletedAt: null,
            createdAt: { gte: since },
            OR: [{ senderType: ORDINARY_MORPH_TYPE }, host],
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { senderType: true, createdAt: true },
        },
      },
    });
    return chats.flatMap(({ messages }) => {
      const start = messages.findIndex(
        (message) => message.senderType === ORDINARY_MORPH_TYPE,
      );
      if (start < 0) {
        return [];
      }
      const reply = messages
        .slice(start + 1)
        .find((message) => message.senderType === BUSINESS_MORPH_TYPE);
      return [
        {
          startedAt: messages[start].createdAt,
          repliedAt: reply?.createdAt ?? null,
        },
      ];
    });
  }
}
