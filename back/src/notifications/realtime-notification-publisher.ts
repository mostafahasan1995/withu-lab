import { Inject, Injectable } from '@nestjs/common';
import {
  GENERAL_EVENT,
  REALTIME_PUBLISHER,
  userChannel,
} from '../infra/realtime';
import type { RealtimePublisher } from '../infra/realtime';
import type {
  NotificationMessage,
  NotificationPublisher,
} from './notification-publisher';

/** Pushes a saved notification to the user's stream (`generalEvent`, payload `{ message, userId }`). */
@Injectable()
export class RealtimeNotificationPublisher implements NotificationPublisher {
  constructor(
    @Inject(REALTIME_PUBLISHER) private readonly realtime: RealtimePublisher,
  ) {}

  publish(userId: string, message: NotificationMessage): Promise<void> {
    return this.realtime.publish(userChannel(userId), GENERAL_EVENT, {
      message,
      userId,
    });
  }
}
