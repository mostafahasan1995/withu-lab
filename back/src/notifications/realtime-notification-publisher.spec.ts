import { FakeRealtimePublisher } from '../infra/realtime';
import { RealtimeNotificationPublisher } from './realtime-notification-publisher';

describe('RealtimeNotificationPublisher', () => {
  it('pushes the message to the user channel as generalEvent', async () => {
    const realtime = new FakeRealtimePublisher();
    const message = {
      data: { title: 't', body: 'b', user_id: 'u1', user_type: 'x' },
      target_id: null,
      type: null,
    };

    await new RealtimeNotificationPublisher(realtime).publish('u1', message);

    expect(realtime.published).toEqual([
      {
        channel: 'private-user.u1',
        event: 'generalEvent',
        payload: { message, userId: 'u1' },
      },
    ]);
  });
});
