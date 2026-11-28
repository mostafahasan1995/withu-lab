import { Inject, Injectable } from '@nestjs/common';
import { ruleKeyFailure } from '../catalog/common/failures';
import { FILE_STORAGE } from '../common/storage/file-storage';
import type { FileStorage, UploadedFile } from '../common/storage/file-storage';
import { isUuid } from '../common/validation/is-uuid';
import { ruleFailure } from '../common/validation/rule-failure';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ChatAccess } from './chat-access.service';
import { ChatAccounts } from './chat-accounts.service';
import { ChatActor } from './chat-actor';
import { presentMessage } from './chat-presenter';
import { ChatRealtime } from './chat-realtime.service';
import type { SendMessageDto } from './chat.dto';
import { assertMessageMedia } from './media-rules';

export const CHAT_MEDIA_FOLDER = 'images/Chat';

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ChatAccess,
    private readonly accounts: ChatAccounts,
    private readonly realtime: ChatRealtime,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  /** Saves a message, updates the reply times, then publishes `MessageSent`. */
  async send(actor: ChatActor, dto: SendMessageDto, file?: UploadedFile) {
    await this.access.requireParticipant(dto.chat_id, actor, () =>
      ruleFailure('chat_id', 'exists'),
    );
    if (file) {
      assertMessageMedia(file);
    } else if (!dto.message) {
      throw ruleKeyFailure(
        'message',
        'required',
        'The message field is required when media is not present.',
      );
    }
    const media = file
      ? await this.storage.save(file, CHAT_MEDIA_FOLDER)
      : null;
    let message;
    try {
      message = await this.prisma.$transaction(async (tx) => {
        const created = await tx.message.create({
          data: {
            chatId: dto.chat_id,
            message: dto.message ?? '',
            media,
            senderId: actor.id,
            senderType: actor.type,
          },
        });
        await this.recordReply(tx, actor, created.createdAt, dto.chat_id);
        return created;
      });
    } catch (error) {
      if (media) {
        await this.storage.delete(media).catch(() => undefined);
      }
      throw error;
    }
    await this.realtime.messageSent(dto.chat_id, presentMessage(message));
    return {
      chat_id: dto.chat_id,
      ...(dto.message ? { message: dto.message } : {}),
    };
  }

  /** Marks the given messages of the chat (sent by others) as read and publishes `MessageRead`. */
  async read(actor: ChatActor, chatId: string, ids: string[]) {
    await this.access.requireParticipant(chatId, actor, () =>
      ruleFailure('chat_id', 'exists'),
    );
    await this.assertMessagesExist(ids);
    await this.markRead(actor, chatId, ids);
    return { ids, chat_id: chatId };
  }

  /** Marks every unread message of the chat that others sent as read; true when any changed. */
  async markChatRead(actor: ChatActor, chatId: string): Promise<boolean> {
    return (await this.markRead(actor, chatId)) > 0;
  }

  private async markRead(
    actor: ChatActor,
    chatId: string,
    ids?: string[],
  ): Promise<number> {
    const where: Prisma.MessageWhereInput = {
      chatId,
      deletedAt: null,
      isRead: false,
      senderId: { not: actor.id },
      ...(ids ? { id: { in: ids } } : {}),
    };
    const readAt = new Date();
    const changed = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.message.findMany({ where, select: { id: true } });
      const changedIds = rows.map((row) => row.id);
      await tx.message.updateMany({
        where: { id: { in: changedIds } },
        data: { isRead: true, readAt },
      });
      return changedIds;
    });
    if (changed.length) {
      await this.realtime.messagesRead(chatId, changed, readAt);
    }
    return changed.length;
  }

  private async assertMessagesExist(ids: string[]): Promise<void> {
    const valid = ids.filter((id) => typeof id === 'string' && isUuid(id));
    const found = valid.length
      ? await this.prisma.message.count({
          where: { id: { in: valid }, deletedAt: null },
        })
      : 0;
    if (found !== new Set(ids).size) {
      throw ruleFailure('ids', 'exists');
    }
  }

  /**
   * A reply answers the messages the other side sent and that had no answer yet:
   * they get `response_time` and the seconds it took; the average is kept on the account.
   */
  private async recordReply(
    tx: Prisma.TransactionClient,
    actor: ChatActor,
    now: Date,
    chatId: string,
  ): Promise<void> {
    const pending = await tx.message.findMany({
      where: {
        chatId,
        senderId: { not: actor.id },
        responseTime: null,
        deletedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!pending.length) {
      return;
    }
    const seconds = (from: Date) =>
      Math.max(0, Math.floor((now.getTime() - from.getTime()) / 1000));
    for (const row of pending) {
      await tx.message.update({
        where: { id: row.id },
        data: { responseTime: now, responseDuration: seconds(row.createdAt) },
      });
    }
    await tx.responseDuration.create({
      data: {
        participantId: actor.id,
        responseDurations: seconds(pending[0].createdAt),
      },
    });
    const average = await tx.responseDuration.aggregate({
      where: { participantId: actor.id },
      _avg: { responseDurations: true },
    });
    await this.accounts.setResponseDuration(
      actor,
      Math.ceil(average._avg.responseDurations ?? 0),
      tx,
    );
  }
}
