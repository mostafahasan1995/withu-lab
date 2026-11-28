import { canJoinChannel, parseChannel } from './channel-access';
import { ChatActor } from './chat-actor';

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CHAT = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const tenant: ChatActor = { type: 'T', id: A };
const owner: ChatActor = { type: 'O', id: B };

describe('parseChannel', () => {
  it('reads conversation and user channels', () => {
    expect(parseChannel(`private-conversation.${CHAT}`)).toEqual({
      kind: 'conversation',
      id: CHAT,
    });
    expect(parseChannel(`private-user.${A}`)).toEqual({ kind: 'user', id: A });
  });

  it.each([
    `conversation.${CHAT}`,
    `presence-conversation.${CHAT}`,
    'private-conversation.1',
    `private-other.${CHAT}`,
    '',
  ])('rejects %s', (name) => {
    expect(parseChannel(name)).toBeNull();
  });
});

describe('canJoinChannel', () => {
  const conversation = { kind: 'conversation', id: CHAT } as const;

  it('lets participants into a conversation', () => {
    expect(canJoinChannel(conversation, tenant, [tenant, owner])).toBe(true);
    expect(canJoinChannel(conversation, owner, [tenant, owner])).toBe(true);
  });

  it('keeps outsiders and same-id accounts of another type out', () => {
    expect(
      canJoinChannel(conversation, { type: 'X', id: 'z' }, [tenant, owner]),
    ).toBe(false);
    expect(
      canJoinChannel(conversation, { type: 'X', id: A }, [tenant, owner]),
    ).toBe(false);
    expect(canJoinChannel(conversation, tenant, [])).toBe(false);
  });

  it('opens a user channel to that user only', () => {
    expect(canJoinChannel({ kind: 'user', id: A }, tenant, [])).toBe(true);
    expect(canJoinChannel({ kind: 'user', id: A }, owner, [])).toBe(false);
  });
});
