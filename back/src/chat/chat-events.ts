import { toLaravelTimestamp } from '../common/serialization/to-api-row';

/** Payloads of the chat events, the same shapes as the old broadcast events. */
export const messageSentPayload = (chatId: string, message: unknown) => ({
  message,
  conversation_id: chatId,
});

export const messageReadPayload = (
  chatId: string,
  ids: string[],
  readAt: Date,
) => ({
  conversation_id: chatId,
  ids,
  read_at: toLaravelTimestamp(readAt),
  read_messages_count: ids.length,
});

export const typingPayload = (
  chatId: string,
  userId: string,
  isTyping: boolean,
) => ({ user_id: userId, is_typing: isTyping, conversation_id: chatId });
