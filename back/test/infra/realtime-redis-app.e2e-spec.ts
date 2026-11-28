import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { RealtimeHub } from '../../src/infra/realtime/realtime-hub';
import { REALTIME_PUBLISHER } from '../../src/infra/realtime/realtime-publisher';
import { RedisRealtimeRelay } from '../../src/infra/realtime/redis-realtime-relay';
import { createTestApp } from '../create-test-app';

/** The whole app with `REALTIME_DRIVER=redis`: the relay is wired and /health sees Redis. */
describe('App with the Redis realtime driver (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    process.env.REALTIME_DRIVER = 'redis';
    app = await createTestApp();
  });

  afterAll(async () => {
    delete process.env.REALTIME_DRIVER;
    await app.close();
  });

  it('reports Redis up in /health', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);

    expect(res.body.data).toEqual({
      status: 'ok',
      database: 'up',
      redis: 'up',
    });
  });

  it('publishes through Redis and reaches the hub of the same app', async () => {
    const publisher = app.get(REALTIME_PUBLISHER);
    const hub = app.get(RealtimeHub);
    expect(publisher).toBeInstanceOf(RedisRealtimeRelay);
    const received = new Promise((resolve) => {
      const sub = hub.stream(['private-user.app-test']).subscribe((event) => {
        sub.unsubscribe();
        resolve(event);
      });
    });

    await publisher.publish('private-user.app-test', 'generalEvent', { a: 1 });

    expect(await received).toMatchObject({ type: 'generalEvent' });
  });
});
