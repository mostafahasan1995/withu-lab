import { Module } from '@nestjs/common';
import { NOTIFICATION_PUBLISHER } from './notification-publisher';
import {
  BusinessNotificationsController,
  OrdinaryNotificationsController,
} from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { RealtimeNotificationPublisher } from './realtime-notification-publisher';

/** In-app notifications. Import this module and call `NotificationsService.notify`. */
@Module({
  controllers: [
    BusinessNotificationsController,
    OrdinaryNotificationsController,
  ],
  providers: [
    NotificationsService,
    {
      provide: NOTIFICATION_PUBLISHER,
      useClass: RealtimeNotificationPublisher,
    },
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
