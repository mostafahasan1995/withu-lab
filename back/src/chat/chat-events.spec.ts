import {
  messageReadPayload,
  messageSentPayload,
  typingPayload,
} from './chat-events';

describe('chat event payloads', () => {
  it('builds MessageSent', () => {
    expect(messageSentPayload('c1', { id: 'm1' })).toEqual({
      message: { id: 'm1' },
      conversation_id: 'c1',
    });
  });

  it('builds MessageRead with the count of ids and a Laravel timestamp', () => {
    expect(
      messageReadPayload('c1', ['a', 'b'], new Date('2024-05-01T09:30:00Z')),
    ).toEqual({
      conversation_id: 'c1',
      ids: ['a', 'b'],
      read_at: '2024-05-01T09:30:00.000000Z',
      read_messages_count: 2,
    });
  });

  it('builds TypingStatusUpdated', () => {
    expect(typingPayload('c1', 'u1', true)).toEqual({
      user_id: 'u1',
      is_typing: true,
      conversation_id: 'c1',
    });
  });
});
