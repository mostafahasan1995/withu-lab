import { Injectable } from '@nestjs/common';
import { MessageEvent } from '@nestjs/common';
import { Observable, Subject, filter, map, merge, interval } from 'rxjs';
import { RealtimePublisher } from './realtime-publisher';

export interface RealtimeEnvelope {
  channel: string;
  event: string;
  payload: unknown;
}

/** Seconds between keep-alive events, so proxies do not close an idle stream. */
export const HEARTBEAT_MS = 25_000;

/**
 * Server-sent events hub: `publish` pushes to every open stream that listens to the channel.
 * Delivery here is in-process. With several server instances, `RedisRealtimeRelay` feeds
 * `deliver` with the events published by the other instances.
 */
@Injectable()
export class RealtimeHub implements RealtimePublisher {
  private readonly bus = new Subject<RealtimeEnvelope>();

  publish(channel: string, event: string, payload: unknown): Promise<void> {
    this.deliver({ channel, event, payload });
    return Promise.resolve();
  }

  /** Entry point for events that come from another instance. */
  deliver(envelope: RealtimeEnvelope): void {
    this.bus.next(envelope);
  }

  /** One SSE stream: the events of the given channels. The SSE event name is the event name. */
  stream(channels: readonly string[]): Observable<MessageEvent> {
    const wanted = new Set(channels);
    const events = this.bus.pipe(
      filter(({ channel }) => wanted.has(channel)),
      map(({ channel, event, payload }): MessageEvent => ({
        type: event,
        data: { channel, payload },
      })),
    );
    const heartbeat = interval(HEARTBEAT_MS).pipe(
      map((): MessageEvent => ({ type: 'ping', data: '' })),
    );
    return merge(events, heartbeat);
  }
}
