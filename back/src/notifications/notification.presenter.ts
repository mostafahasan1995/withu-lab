import { toApiRow } from '../common/serialization/to-api-row';
import { Notification } from '../generated/prisma/client';

type Stored = { data?: Record<string, unknown> } & Record<string, unknown>;

/**
 * Old `Notification::getDataAttribute`: the stored `{ data: {...}, target_id, type }`
 * is returned flat (`title`, `body`, `user_id`, `user_type`, `target_id`, `type`).
 */
export function presentNotification(
  notification: Notification,
): Record<string, unknown> {
  const stored: Stored | null =
    typeof notification.data === 'string'
      ? (JSON.parse(notification.data) as Stored)
      : (notification.data as Stored | null);
  const { data: inner, ...rest } = stored ?? {};
  return {
    ...toApiRow(notification, ['data']),
    data: stored ? { ...inner, ...rest } : null,
  };
}
