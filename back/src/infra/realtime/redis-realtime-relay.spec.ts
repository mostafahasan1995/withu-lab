import { firstValueFrom, take, toArray } from 'rxjs';
import { RealtimeHub } from './realtime-hub';
import {
  RELAY_CHANNEL,
  RedisRealtimeRelay,
  RelayClients,
  RelayRedis,
} from './redis-realtime-relay';

/** A Redis server in memory: everything published reaches every subscribed client. */
class FakeRedisServer {
  private readonly listeners: ((channel: string, message: string) => void)[] =
    [];
  down = false;

  client(): RelayRedis {
    let listener: ((channel: string, message: string) => void) | undefined;
    return {
      publish: (channel, message) => {
        if (this.down) {
          return Promise.reject(new Error('connection refused'));
        }
        this.listeners.forEach((l) => l(channel, message));
        return Promise.resolve(1);
      },
      subscribe: () => {
        if (listener) {
          this.listeners.push(listener);
        }
        return Promise.resolve();
      },
      on: (_event, l) => {
        listener = l;
      },
      ping: () =>
        this.down
          ? Promise.reject(new Error('connection refused'))
          : Promise.resolve('PONG'),
      quit: () => Promise.resolve('OK'),
    };
  }

  clients(): RelayClients {
    return { publisher: this.client(), subscriber: this.client() };
  }
}

async function instance(server: FakeRedisServer) {
  const hub = new RealtimeHub();
  const relay = new RedisRealtimeRelay(hub, server.clients());
  relay.onModuleInit();
  await relay.ready;
  return { hub, relay };
}

describe('RedisRealtimeRelay', () => {
  it('delivers an event to the streams of every instance, once', async () => {
    const server = new FakeRedisServer();
    const a = await instance(server);
    const b = await instance(server);
    const onA = firstValueFrom(a.hub.stream(['room']).pipe(take(1), toArray()));
    const onB = firstValueFrom(b.hub.stream(['room']).pipe(take(2), toArray()));

    await a.relay.publish('room', 'hello', { n: 1 });
    await b.relay.publish('room', 'again', { n: 2 });

    expect(await onA).toEqual([
      { type: 'hello', data: { channel: 'room', payload: { n: 1 } } },
    ]);
    expect(await onB).toEqual([
      { type: 'hello', data: { channel: 'room', payload: { n: 1 } } },
      { type: 'again', data: { channel: 'room', payload: { n: 2 } } },
    ]);
  });

  it('does not deliver directly: only the message that comes back through Redis', async () => {
    const server = new FakeRedisServer();
    const { hub, relay } = await instance(server);
    const deliver = jest.spyOn(hub, 'deliver');

    await relay.publish('room', 'hello', null);

    expect(deliver).toHaveBeenCalledTimes(1);
  });

  it('delivers to its own streams when Redis is down', async () => {
    const server = new FakeRedisServer();
    const a = await instance(server);
    const b = await instance(server);
    server.down = true;
    const onA = firstValueFrom(a.hub.stream(['room']).pipe(take(1), toArray()));
    const onB = jest.fn();
    b.hub.stream(['room']).subscribe(onB);

    await a.relay.publish('room', 'hello', { n: 1 });

    expect(await onA).toHaveLength(1);
    expect(onB).not.toHaveBeenCalled();
    await expect(a.relay.ping()).rejects.toThrow('connection refused');
  });

  it('ignores relay messages that are not events', async () => {
    const server = new FakeRedisServer();
    const { hub } = await instance(server);
    const received = jest.fn();
    hub.stream(['room']).subscribe(received);
    const outsider = server.client();

    await outsider.publish(RELAY_CHANNEL, 'not json');
    await outsider.publish(RELAY_CHANNEL, JSON.stringify({ channel: 5 }));

    expect(received).not.toHaveBeenCalled();
  });
});
