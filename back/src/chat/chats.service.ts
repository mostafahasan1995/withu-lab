import {
  Inject,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { FILE_STORAGE } from '../common/storage/file-storage';
import type { FileStorage, UploadedFile } from '../common/storage/file-storage';
import { paginateOrAll } from '../common/pagination/paginate';
import type { PageRequest } from '../common/pagination/paginate';
import { BUSINESS_MORPH_TYPE } from '../common/morph-types';
import { fromAppDateTime } from '../common/serialization/app-time';
import { toApiRow } from '../common/serialization/to-api-row';
import { isUuid } from '../common/validation/is-uuid';
import { ruleFailure } from '../common/validation/rule-failure';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ChatAccess } from './chat-access.service';
import { ChatActor } from './chat-actor';
import { ChatLoader } from './chat-loader.service';
import { presentChat, presentMessage } from './chat-presenter';
import { ChatRealtime } from './chat-realtime.service';
import type { CreateChatDto } from './chat.dto';
import { assertChatMedia } from './media-rules';
import { CHAT_MEDIA_FOLDER, MessagesService } from './messages.service';
import { canAttachQuote, quotedDates } from './quote-rules';

@Injectable()
export class ChatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ChatAccess,
    private readonly loader: ChatLoader,
    private readonly messages: MessagesService,
    private readonly realtime: ChatRealtime,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  /** The actor's chats, newest message first, in the old custom paginator shape. */
  async index(actor: ChatActor, page: PageRequest, search?: string) {
    const sorted = await this.sortedChatIds(actor, search);
    const result = await paginateOrAll(
      async (skip, take) =>
        this.presentChats(
          sorted.slice(skip, take === undefined ? undefined : skip + take),
          actor,
        ),
      () => Promise.resolve(sorted.length),
      page,
    );
    if (Array.isArray(result)) {
      return result;
    }
    const { links: _links, path: _path, ...custom } = result;
    return custom;
  }

  /** The chat with its messages; the caller's unread messages are then marked read. */
  async show(
    actor: ChatActor,
    chatId: string,
    sort: string,
    page: PageRequest,
  ) {
    await this.access.requireParticipant(chatId, actor);
    const [context] = [
      ...(await this.loader.contexts([chatId], actor)).values(),
    ];
    const direction = sort.toLowerCase() === 'desc' ? 'desc' : 'asc';
    const where = { chatId, deletedAt: null };
    const messages = await paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.message.findMany({
            where,
            orderBy: [{ createdAt: direction }, { id: direction }],
            skip,
            take,
          })
        ).map((message) =>
          presentMessage(
            message,
            context.unitChats.find((row) => row.messageId === message.id) ??
              null,
          ),
        ),
      () => this.prisma.message.count({ where }),
      page,
    );
    const data = {
      ...presentChat({ ...context, unreadCount: 0 }, false),
      messages,
    };
    await this.messages.markChatRead(actor, chatId);
    return data;
  }

  /** Tenant writes to the owner of a unit: finds or creates their chat, saves the first message. */
  async openForUnit(actor: ChatActor, dto: CreateChatDto, file?: UploadedFile) {
    const unit = isUuid(dto.unit_id)
      ? await this.prisma.unit.findFirst({
          where: { id: dto.unit_id, deletedAt: null },
          include: { property: true },
        })
      : null;
    if (!unit) {
      throw ruleFailure('unit_id', 'exists');
    }
    const quote = isUuid(dto.reservation_details)
      ? await this.prisma.reservationPrice.findUnique({
          where: { id: dto.reservation_details },
        })
      : null;
    if (!quote || !canAttachQuote(quote, actor.id, unit.id, new Date())) {
      throw ruleFailure('reservation_details', 'exists');
    }
    if (file) {
      assertChatMedia(file);
    }
    const owner = unit.property
      ? await this.prisma.user.findFirst({
          where: { id: unit.property.userId, deletedAt: null },
        })
      : null;
    if (!owner) {
      throw new InternalServerErrorException('infra.some_problem');
    }
    const ownerActor = { type: BUSINESS_MORPH_TYPE, id: owner.id };
    const media = file
      ? await this.storage.save(file, CHAT_MEDIA_FOLDER)
      : null;
    const dates = quotedDates(quote.priceDetails);

    let result;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        const chat =
          (await this.findCommonChat(tx, ownerActor, actor)) ??
          (await tx.chat.create({
            data: {
              participants: {
                create: [
                  {
                    participantId: ownerActor.id,
                    participantType: ownerActor.type,
                  },
                  { participantId: actor.id, participantType: actor.type },
                ],
              },
            },
          }));
        const message = await tx.message.create({
          data: {
            chatId: chat.id,
            message: dto.message ?? '',
            media,
            senderId: actor.id,
            senderType: actor.type,
          },
        });
        await tx.unitsChat.create({
          data: {
            chatId: chat.id,
            unitId: unit.id,
            messageId: message.id,
            reservationPriceId: quote.id,
            from: dates.from ? fromAppDateTime(dates.from) : null,
            to: dates.to ? fromAppDateTime(dates.to) : null,
          },
        });
        return { chat, message };
      });
    } catch (error) {
      if (media) {
        await this.storage.delete(media).catch(() => undefined);
      }
      throw error;
    }
    await this.realtime.messageSent(
      result.chat.id,
      presentMessage(result.message),
    );
    return toApiRow(result.chat);
  }

  /** Soft-deletes a chat the actor takes part in. */
  async remove(actor: ChatActor, chatId: string) {
    await this.access.requireParticipant(chatId, actor);
    await this.prisma.chat.update({
      where: { id: chatId },
      data: { deletedAt: new Date() },
    });
    return [];
  }

  /** Marks the chat's unread messages from others as read; true when any changed. */
  async markRead(actor: ChatActor, chatId: string) {
    await this.access.requireParticipant(chatId, actor);
    return this.messages.markChatRead(actor, chatId);
  }

  async typing(actor: ChatActor, chatId: string, isTyping: boolean) {
    await this.access.requireParticipant(chatId, actor, () =>
      ruleFailure('chat_id', 'exists'),
    );
    await this.realtime.typing(chatId, actor.id, isTyping);
    return [];
  }

  private findCommonChat(
    tx: Prisma.TransactionClient,
    owner: ChatActor,
    tenant: ChatActor,
  ) {
    const member = (a: ChatActor) => ({
      participants: {
        some: { participantType: a.type, participantId: a.id, deletedAt: null },
      },
    });
    return tx.chat.findFirst({
      where: { deletedAt: null, AND: [member(owner), member(tenant)] },
    });
  }

  private async presentChats(ids: string[], actor: ChatActor) {
    const contexts = await this.loader.contexts(ids, actor);
    return ids.flatMap((id) => {
      const context = contexts.get(id);
      return context ? [presentChat(context, true)] : [];
    });
  }

  /** Ids of the actor's chats that match `search`, newest message first (no messages last). */
  private async sortedChatIds(actor: ChatActor, search?: string) {
    const where: Prisma.ChatWhereInput = {
      deletedAt: null,
      participants: {
        some: {
          participantType: actor.type,
          participantId: actor.id,
          deletedAt: null,
        },
      },
    };
    if (search) {
      const like = { contains: search, mode: 'insensitive' as const };
      const byAccount = { OR: [{ username: like }, { phone: like }] };
      const [users, ordinaries] = await Promise.all([
        this.prisma.user.findMany({ where: byAccount, select: { id: true } }),
        this.prisma.userOrdinary.findMany({
          where: byAccount,
          select: { id: true },
        }),
      ]);
      where.OR = [
        {
          participants: {
            some: {
              participantId: { in: [...users, ...ordinaries].map((a) => a.id) },
            },
          },
        },
        {
          unitsChats: {
            some: { unit: { OR: [{ title: like }, { description: like }] } },
          },
        },
      ];
    }
    const chats = await this.prisma.chat.findMany({
      where,
      select: {
        id: true,
        messages: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { createdAt: true },
        },
      },
    });
    const latest = (chat: (typeof chats)[number]) =>
      chat.messages[0]?.createdAt.getTime() ?? -1;
    return chats
      .sort((a, b) => latest(b) - latest(a) || a.id.localeCompare(b.id))
      .map((chat) => chat.id);
  }
}
