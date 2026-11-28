import { firstValueFrom, take, toArray } from 'rxjs';
import { RealtimeHub } from '../../src/infra/realtime/realtime-hub';
import {
  createRelayClients,
  RedisRealtimeRelay,
} from '../../src/infra/realtime/redis-realtime-relay';

const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';

/** Two server instances on the real Redis. */
describe('Realtime Redis relay (e2e)', () => {
  const instances: RedisRealtimeRelay[] = [];

  async function startInstance() {
    const hub = new RealtimeHub();
    const relay = new RedisRealtimeRelay(hub, createRelayClients(REDIS_URL));
    relay.onModuleInit();
    await relay.ready;
    instances.push(relay);
    return { hub, relay };
  }

  afterAll(async () => {
    await Promise.all(instances.map((relay) => relay.onApplicationShutdown()));
  });

  it('delivers an event published on one instance to the stream of the other, once', async () => {
    const a = await startInstance();
    const b = await startInstance();
    const channel = `private-user.${Date.now()}`;
    const onA = firstValueFrom(
      a.hub.stream([channel]).pipe(take(1), toArray()),
    );
    const onB = firstValueFrom(
      b.hub.stream([channel]).pipe(take(1), toArray()),
    );
    const extraOnB = jest.fn();
    b.hub.stream([channel]).subscribe(extraOnB);

    await a.relay.publish(channel, 'generalEvent', { text: 'hi' });

    const expected = [
      { type: 'generalEvent', data: { channel, payload: { text: 'hi' } } },
    ];
    expect(await onA).toEqual(expected);
    expect(await onB).toEqual(expected);
    // Give a duplicate time to arrive.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(extraOnB).toHaveBeenCalledTimes(1);
  });

  it('answers a ping', async () => {
    const { relay } = await startInstance();

    await expect(relay.ping()).resolves.toBeUndefined();
  });
});
