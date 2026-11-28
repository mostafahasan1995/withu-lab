import { firstValueFrom, take, toArray } from 'rxjs';
import { FakeRealtimePublisher } from './adapters';
import { RealtimeHub } from './realtime-hub';
import {
  CHAT_EVENTS,
  GENERAL_EVENT,
  conversationChannel,
  userChannel,
} from './realtime-events';

describe('realtime names', () => {
  it('keeps the channel and event names of the old app', () => {
    expect(userChannel('abc')).toBe('private-user.abc');
    expect(conversationChannel('c1')).toBe('private-conversation.c1');
    expect(GENERAL_EVENT).toBe('generalEvent');
    expect(CHAT_EVENTS.messageSent).toBe(
      'App\\Events\\Common\\RealTime\\MessageSent',
    );
  });
});

describe('RealtimeHub', () => {
  it('sends events of the listened channels as named SSE messages', async () => {
    const hub = new RealtimeHub();
    const received = firstValueFrom(
      hub.stream(['a', 'b']).pipe(take(2), toArray()),
    );

    await hub.publish('a', 'one', { x: 1 });
    await hub.publish('c', 'skipped', { x: 2 });
    await hub.publish('b', 'two', { x: 3 });

    expect(await received).toEqual([
      { type: 'one', data: { channel: 'a', payload: { x: 1 } } },
      { type: 'two', data: { channel: 'b', payload: { x: 3 } } },
    ]);
  });

  it('delivers events that come from another instance', async () => {
    const hub = new RealtimeHub();
    const received = firstValueFrom(hub.stream(['a']));

    hub.deliver({ channel: 'a', event: 'e', payload: 1 });

    expect(await received).toEqual({
      type: 'e',
      data: { channel: 'a', payload: 1 },
    });
  });

  it('sends a ping while idle', async () => {
    jest.useFakeTimers();
    const hub = new RealtimeHub();
    const received = firstValueFrom(hub.stream(['a']));

    await jest.advanceTimersByTimeAsync(25_000);

    expect(await received).toEqual({ type: 'ping', data: '' });
    jest.useRealTimers();
  });
});

describe('FakeRealtimePublisher', () => {
  it('records published events', async () => {
    const fake = new FakeRealtimePublisher();

    await fake.publish('c', 'e', { x: 1 });

    expect(fake.published).toEqual([
      { channel: 'c', event: 'e', payload: { x: 1 } },
    ]);
  });
});
