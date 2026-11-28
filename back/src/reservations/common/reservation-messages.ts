import type { NewNotification } from '../../notifications/notifications.service';

/** Notification texts of the old code (hard-coded Arabic, spaces included). */
export const NEW_RESERVATION = {
  title: 'حجز جديد',
  body: (id: string | null) => `تم إضافة حجز جديد  ${id}`,
};
export const ACCEPTED_RESERVATION = {
  title: 'حجز مقبول',
  body: (id: string | null) => `تم قبول الحجز  ${id}`,
};
export const CANCELLED_RESERVATION = {
  title: 'حجز ملغى',
  /** The cancel route and the cancel service wrote slightly different bodies. */
  body: (id: string | null) => `تم الغاء الحجز  ${id}`,
  bodyOfService: (id: string | null) => `تم الغاء الحجز ${id}`,
};

/** Notifications collected inside a transaction and sent once it has been committed. */
export type Outbox = NewNotification[];

/** A notification about a reservation, for the lessor or for the tenant. */
export const aboutReservation = (
  reservationId: string,
  to: Pick<NewNotification, 'actor' | 'userId'>,
  text: { title: string; body: string },
): NewNotification => ({
  ...to,
  title: text.title,
  body: text.body,
  targetId: reservationId,
  type: 'Reservation',
});
