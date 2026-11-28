import { RealtimePublisher } from './realtime-publisher';

export interface PublishedEvent {
  channel: string;
  event: string;
  payload: unknown;
}

/** Fake for tests: records what was published. */
export class FakeRealtimePublisher implements RealtimePublisher {
  readonly published: PublishedEvent[] = [];

  publish(channel: string, event: string, payload: unknown): Promise<void> {
    this.published.push({ channel, event, payload });
    return Promise.resolve();
  }
}
