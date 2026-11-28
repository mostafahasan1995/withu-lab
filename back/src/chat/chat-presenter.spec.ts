import { presentChat, presentMessage } from './chat-presenter';

const created = new Date('2024-05-01T09:30:00Z');
const message = {
  id: 'm1',
  chatId: 'c1',
  message: 'hi',
  media: null,
  isRead: false,
  readAt: null,
  responseTime: null,
  responseDuration: null,
  senderId: 's1',
  senderType: 'T',
  createdAt: created,
} as never;

describe('presentMessage', () => {
  it('uses the old column names and hides chat_id', () => {
    expect(presentMessage(message)).toEqual({
      id: 'm1',
      message: 'hi',
      media: null,
      is_read: false,
      read_at: null,
      response_time: null,
      response_duration: null,
      chat_participant_table_id: 's1',
      chat_participant_table_type: 'T',
      created_at: '2024-05-01T09:30:00.000000Z',
    });
  });

  it('adds message_query only when given', () => {
    expect(presentMessage(message, null)).toHaveProperty('message_query', null);
  });
});

describe('presentChat', () => {
  it('keeps the null-filled last_message of a chat without messages', () => {
    const chat = presentChat(
      {
        chat: { id: 'c1', createdAt: created },
        unreadCount: 0,
        lastMessage: null,
        unitChats: [],
        participants: [],
        sender: null,
      },
      true,
    );
    expect(chat.created_at).toBe('2024-05-01 12:30:00');
    expect(chat.latest_message_date).toBeNull();
    expect(chat.last_message.message_id).toBeNull();
    expect(chat.last_message.sender).toHaveProperty('response_duration', null);
  });
});
