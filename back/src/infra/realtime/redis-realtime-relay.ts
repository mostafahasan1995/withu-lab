import { Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { Redis } from 'ioredis';
import { RealtimeEnvelope, RealtimeHub } from './realtime-hub';
import { RealtimePublisher } from './realtime-publisher';

/** The Redis pub/sub channel every server instance publishes to and listens on. */
export const RELAY_CHANNEL = 'withu:realtime';

/** The parts of an ioredis client the relay uses. */
export interface RelayRedis {
  publish(channel: string, message: string): Promise<unknown>;
  subscribe(channel: string): Promise<unknown>;
  on(
    event: 'message',
    listener: (channel: string, message: string) => void,
  ): unknown;
  ping(): Promise<unknown>;
  quit(): Promise<unknown>;
}

/** A subscribed connection cannot publish, so the relay needs two. */
export interface RelayClients {
  publisher: RelayRedis;
  subscriber: RelayRedis;
}

export function createRelayClients(redisUrl: string): RelayClients {
  const logger = new Logger('RealtimeRelay');
  const onError = (error: Error) => logger.error(error.message);
  // A publish waits at most 2 s for Redis, then fails so the relay can fall back to local delivery.
  const publisher = new Redis(redisUrl, {
    maxRetriesPerRequest: 1,
    commandTimeout: 2_000,
  });
  const subscriber = new Redis(redisUrl);
  publisher.on('error', onError);
  subscriber.on('error', onError);
  return { publisher, subscriber };
}

/**
 * Sends every event through Redis pub/sub so each server instance (API or worker) delivers it
 * to its own open streams. The publishing instance receives its own message back and delivers
 * it then, so an event is never delivered twice. If Redis is unreachable, the event is delivered
 * to this instance's streams only.
 */
export class RedisRealtimeRelay
  implements RealtimePublisher, OnModuleInit, OnApplicationShutdown
{
  private readonly logger = new Logger(RedisRealtimeRelay.name);
  /** Settles when the subscription is in place. */
  ready: Promise<void> = Promise.resolve();

  constructor(
    private readonly hub: RealtimeHub,
    private readonly clients: RelayClients,
  ) {}

  onModuleInit(): void {
    this.clients.subscriber.on('message', (_channel, message) =>
      this.receive(message),
    );
    // Not awaited: the app must start even while Redis is down; ioredis subscribes once it is up.
    this.ready = this.clients.subscriber
      .subscribe(RELAY_CHANNEL)
      .then(() => undefined)
      .catch((error: Error) => this.logger.error(error.message));
  }

  async publish(
    channel: string,
    event: string,
    payload: unknown,
  ): Promise<void> {
    const envelope: RealtimeEnvelope = { channel, event, payload };
    try {
      await this.clients.publisher.publish(
        RELAY_CHANNEL,
        JSON.stringify(envelope),
      );
    } catch (error) {
      this.logger.error(
        `Redis publish failed, delivering locally only: ${(error as Error).message}`,
      );
      this.hub.deliver(envelope);
    }
  }

  async ping(): Promise<void> {
    await this.clients.publisher.ping();
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.allSettled([
      this.clients.publisher.quit(),
      this.clients.subscriber.quit(),
    ]);
  }

  private receive(message: string): void {
    try {
      const envelope = JSON.parse(message) as Partial<RealtimeEnvelope>;
      if (
        typeof envelope.channel === 'string' &&
        typeof envelope.event === 'string'
      ) {
        this.hub.deliver(envelope as RealtimeEnvelope);
      }
    } catch {
      this.logger.warn('Ignored a relay message that is not valid JSON');
    }
  }
}
