import { toAppDateTime } from '../common/serialization/app-time';
import { toLaravelTimestamp } from '../common/serialization/to-api-row';
import type { Prisma } from '../generated/prisma/client';

export type MessageRow = Prisma.MessageGetPayload<object>;
export type UnitChatRow = Prisma.UnitsChatGetPayload<{
  include: { unit: true; reservationPrice: true };
}>;

/** An account (tenant, lessor or admin) as the chat lists show it. */
export interface AccountView {
  id: string | null;
  username: string | null;
  email: string | null;
  phone: string | null;
  image: string | null;
  response_duration: number | null;
}

export const NO_ACCOUNT: AccountView = {
  id: null,
  username: null,
  email: null,
  phone: null,
  image: null,
  response_duration: null,
};

const dateTime = (date: Date | null) => (date ? toAppDateTime(date) : null);

/** The unit and price-quote context of a message (old `UnitsChats` model JSON). */
export function presentUnitChat(row: UnitChatRow | null | undefined) {
  if (!row) {
    return null;
  }
  const { unit, reservationPrice } = row;
  return {
    status: row.status,
    from: dateTime(row.from),
    to: dateTime(row.to),
    unit: unit && presentUnit(unit),
    reservation_details: reservationPrice && {
      id: reservationPrice.id,
      price_details: reservationPrice.priceDetails,
    },
  };
}

export function presentUnit(unit: UnitChatRow['unit'] & object) {
  return {
    id: unit.id,
    unique_id: unit.uniqueId,
    title: unit.title,
    description: unit.description,
    'main-image': unit.mainImage,
  };
}

/** The old `Message` model JSON; `query` is the loaded `messageQuery` relation, when there is one. */
export function presentMessage(
  message: MessageRow,
  query?: UnitChatRow | null,
) {
  return {
    id: message.id,
    message: message.message,
    media: message.media,
    is_read: message.isRead,
    read_at: dateTime(message.readAt),
    response_time: dateTime(message.responseTime),
    response_duration: message.responseDuration,
    chat_participant_table_id: message.senderId,
    chat_participant_table_type: message.senderType,
    created_at: toLaravelTimestamp(message.createdAt),
    ...(query === undefined ? {} : { message_query: presentUnitChat(query) }),
  };
}

export interface ChatContext {
  chat: { id: string; createdAt: Date };
  unreadCount: number;
  lastMessage: MessageRow | null;
  /** `units_chats` rows of the chat, oldest first. */
  unitChats: UnitChatRow[];
  participants: AccountView[];
  /** The sender of the last message, when the account still exists. */
  sender: AccountView | null;
}

/** Fields of `ChatResource` and `ChatWithMessagesResource` (the old chat JSON). */
export function presentChat(context: ChatContext, withDuration: boolean) {
  const { chat, lastMessage, unitChats } = context;
  const sender = context.sender ?? NO_ACCOUNT;
  const { response_duration: duration, ...senderView } = sender;
  const latestQuery = unitChats.at(-1);
  const messageQuery = lastMessage
    ? unitChats.find((row) => row.messageId === lastMessage.id)
    : undefined;
  return {
    id: chat.id,
    created_at: toAppDateTime(chat.createdAt),
    unread_messages_count: context.unreadCount,
    latest_message_date: lastMessage
      ? toLaravelTimestamp(lastMessage.createdAt)
      : null,
    latest_query: presentUnitChat(latestQuery),
    last_message: {
      chat_id: lastMessage?.chatId ?? null,
      message_id: lastMessage?.id ?? null,
      message: lastMessage?.message ?? null,
      media: lastMessage?.media ?? null,
      is_read: lastMessage?.isRead ?? null,
      read_at: dateTime(lastMessage?.readAt ?? null),
      response_time: dateTime(lastMessage?.responseTime ?? null),
      response_duration: lastMessage?.responseDuration ?? null,
      messageQuery: presentUnitChat(messageQuery),
      sender: withDuration
        ? { ...senderView, response_duration: duration }
        : senderView,
    },
    units: unitChats.flatMap((row) =>
      row.unit ? [presentUnit(row.unit)] : [],
    ),
    participants: context.participants,
  };
}
