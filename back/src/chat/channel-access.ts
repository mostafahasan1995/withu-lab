import { ChatActor, sameActor } from './chat-actor';

export interface ChannelRef {
  kind: 'conversation' | 'user';
  id: string;
}

const CHANNEL = /^private-(conversation|user)\.([0-9a-f-]{36})$/i;

/** Reads `private-conversation.<id>` and `private-user.<id>`; anything else is null. */
export function parseChannel(name: string): ChannelRef | null {
  const match = CHANNEL.exec(name);
  return match ? { kind: match[1] as ChannelRef['kind'], id: match[2] } : null;
}

/**
 * A conversation channel is open to the participants of that chat only,
 * a user channel to that user only. `participants` are the members of the chat in `channel`.
 */
export function canJoinChannel(
  channel: ChannelRef,
  actor: ChatActor,
  participants: readonly ChatActor[],
): boolean {
  return channel.kind === 'user'
    ? channel.id === actor.id
    : participants.some((participant) => sameActor(participant, actor));
}
