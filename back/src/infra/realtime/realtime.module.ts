import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Environment,
  EnvironmentVariables,
  RealtimeDriver,
} from '../../config/env.validation';
import { RealtimeHub } from './realtime-hub';
import { REALTIME_PUBLISHER, RealtimePublisher } from './realtime-publisher';
import { createRelayClients, RedisRealtimeRelay } from './redis-realtime-relay';

export function createRealtimePublisher(
  config: ConfigService<EnvironmentVariables, true>,
  hub: RealtimeHub,
): RealtimePublisher {
  const isTest = config.get('NODE_ENV', { infer: true }) === Environment.Test;
  const driver =
    config.get('REALTIME_DRIVER', { infer: true }) ??
    (isTest ? RealtimeDriver.Memory : RealtimeDriver.Redis);

  return driver === RealtimeDriver.Memory
    ? hub
    : new RedisRealtimeRelay(
        hub,
        createRelayClients(config.get('REDIS_URL', { infer: true })),
      );
}

/**
 * Provides `REALTIME_PUBLISHER` and the hub that holds the open streams. The publisher is a Redis
 * relay (all instances see every event) or the hub itself (`REALTIME_DRIVER=memory`, default in tests).
 */
@Global()
@Module({
  providers: [
    RealtimeHub,
    {
      provide: REALTIME_PUBLISHER,
      inject: [ConfigService, RealtimeHub],
      useFactory: createRealtimePublisher,
    },
  ],
  exports: [REALTIME_PUBLISHER, RealtimeHub],
})
export class RealtimeModule {}
