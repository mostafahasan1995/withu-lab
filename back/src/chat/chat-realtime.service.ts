import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  CHAT_EVENTS,
  conversationChannel,
  REALTIME_PUBLISHER,
} from '../infra/realtime';
import type { RealtimePublisher } from '../infra/realtime';
import {
  messageReadPayload,
  messageSentPayload,
  typingPayload,
} from './chat-events';

/** Publishes chat events after the data is saved. A failed publish is logged, never thrown. */
@Injectable()
export class ChatRealtime {
  private readonly logger = new Logger(ChatRealtime.name);

  constructor(
    @Inject(REALTIME_PUBLISHER) private readonly publisher: RealtimePublisher,
  ) {}

  messageSent(chatId: string, message: unknown): Promise<void> {
    return this.send(
      chatId,
      CHAT_EVENTS.messageSent,
      messageSentPayload(chatId, message),
    );
  }

  messagesRead(chatId: string, ids: string[], readAt: Date): Promise<void> {
    return this.send(
      chatId,
      CHAT_EVENTS.messageRead,
      messageReadPayload(chatId, ids, readAt),
    );
  }

  typing(chatId: string, userId: string, isTyping: boolean): Promise<void> {
    return this.send(
      chatId,
      CHAT_EVENTS.typingStatusUpdated,
      typingPayload(chatId, userId, isTyping),
    );
  }

  private async send(
    chatId: string,
    event: string,
    payload: unknown,
  ): Promise<void> {
    try {
      await this.publisher.publish(conversationChannel(chatId), event, payload);
    } catch (error) {
      this.logger.warn(
        `Could not publish ${event} to chat ${chatId}: ${String(error)}`,
      );
    }
  }
}
