/** What the old `NotificationRepo::buildMessage` stored and `GeneralEvent` pushed. */
export interface NotificationMessage {
  data: {
    title: string;
    body: string;
    user_id: string;
    user_type: string;
  };
  target_id: string | null;
  /** `Unit`, `Reservation` or `Property` (old `TypeNotification`). */
  type: string | null;
}

/**
 * Pushes a saved notification to the user in real time (channel
 * `private-user.{userId}`, event `generalEvent`). The infra module provides the real one.
 */
export interface NotificationPublisher {
  publish(userId: string, message: NotificationMessage): Promise<void>;
}

export const NOTIFICATION_PUBLISHER = Symbol('NOTIFICATION_PUBLISHER');
