/**
 * Channel and event names of the old app (Laravel broadcasting), so that
 * the mobile and web clients keep listening to the same names.
 * The `private-` prefix is kept, as Laravel added it on Pusher.
 */
export const privateChannel = (name: string): string => `private-${name}`;

/** Notifications of one user. */
export const userChannel = (userId: string): string =>
  privateChannel(`user.${userId}`);

/** Messages, read receipts and typing of one chat. */
export const conversationChannel = (chatId: string): string =>
  privateChannel(`conversation.${chatId}`);

/** `GeneralEvent` (`broadcastAs`), payload `{ message, userId }`. */
export const GENERAL_EVENT = 'generalEvent';

// The chat events have no `broadcastAs`, so Laravel used the class name.
export const CHAT_EVENTS = {
  /** payload `{ message, conversation_id }` */
  messageSent: 'App\\Events\\Common\\RealTime\\MessageSent',
  /** payload `{ conversation_id, ids, read_at, read_messages_count }` */
  messageRead: 'App\\Events\\Common\\RealTime\\MessageRead',
  /** payload `{ user_id, is_typing, conversation_id }` */
  typingStatusUpdated: 'App\\Events\\Common\\RealTime\\TypingStatusUpdated',
  /** payload `{ user_id, is_connected }` */
  userConnectionStatusUpdated:
    'App\\Events\\Common\\RealTime\\UserConnectionStatusUpdated',
} as const;
