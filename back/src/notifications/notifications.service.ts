import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  BUSINESS_MORPH_TYPE,
  ORDINARY_MORPH_TYPE,
} from '../common/morph-types';
import { paginateOrAll, PageRequest } from '../common/pagination/paginate';
import { isUuid } from '../common/validation/is-uuid';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NOTIFICATION_PUBLISHER } from './notification-publisher';
import type {
  NotificationMessage,
  NotificationPublisher,
} from './notification-publisher';
import { presentNotification } from './notification.presenter';

export type NotificationActor = 'business' | 'ordinary';

export interface NewNotification {
  actor: NotificationActor;
  userId: string;
  title: string;
  body: string;
  /** Id of the unit, reservation or property the notification is about. */
  targetId?: string;
  /** `Unit`, `Reservation` or `Property`. */
  type?: string;
}

const USER_TYPES = {
  business: BUSINESS_MORPH_TYPE,
  ordinary: ORDINARY_MORPH_TYPE,
} as const;

/**
 * Stores and serves in-app notifications. Other modules call `notify` to create one;
 * the controllers serve the user's own list.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(NOTIFICATION_PUBLISHER)
    private readonly publisher: NotificationPublisher,
  ) {}

  /** Saves a notification and pushes it. A failed push never fails the caller. */
  async notify(input: NewNotification): Promise<NotificationMessage> {
    const message: NotificationMessage = {
      data: {
        title: input.title,
        body: input.body,
        user_id: input.userId,
        user_type: USER_TYPES[input.actor],
      },
      target_id: input.targetId ?? null,
      type: input.type ?? null,
    };
    await this.prisma.notification.create({
      data: {
        userId: input.userId,
        userType: USER_TYPES[input.actor],
        data: message as unknown as Prisma.InputJsonValue,
      },
    });
    await this.publisher
      .publish(input.userId, message)
      .catch((error: unknown) =>
        this.logger.warn(`Notification push failed: ${String(error)}`),
      );
    return message;
  }

  list(actor: NotificationActor, userId: string, page: PageRequest) {
    const where = this.own(actor, userId);
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.notification.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip,
            take,
          })
        ).map(presentNotification),
      () => this.prisma.notification.count({ where }),
      page,
    );
  }

  async readAll(actor: NotificationActor, userId: string): Promise<true> {
    await this.markRead(this.own(actor, userId));
    return true;
  }

  /** Marks everything read, then lists (the old `makeReadForFlutter`). */
  async readAllAndList(
    actor: NotificationActor,
    userId: string,
    page: PageRequest,
  ) {
    await this.markRead(this.own(actor, userId));
    return this.list(actor, userId, page);
  }

  async readOne(actor: NotificationActor, userId: string, id: string) {
    const where = { ...this.own(actor, userId), id };
    if (!isUuid(id)) {
      return null;
    }
    await this.markRead(where);
    return this.find(where);
  }

  show(actor: NotificationActor, userId: string, id: string) {
    return isUuid(id)
      ? this.find({ ...this.own(actor, userId), id })
      : Promise.resolve(null);
  }

  /** Deletes the user's own notifications among `ids` and returns them. */
  async remove(actor: NotificationActor, userId: string, ids: string[]) {
    const where: Prisma.NotificationWhereInput = {
      ...this.own(actor, userId),
      id: { in: ids.filter((id) => typeof id === 'string' && isUuid(id)) },
    };
    const found = await this.prisma.notification.findMany({ where });
    await this.prisma.notification.deleteMany({ where });
    return found.map(presentNotification);
  }

  private async find(where: Prisma.NotificationWhereInput) {
    const row = await this.prisma.notification.findFirst({ where });
    return row && presentNotification(row);
  }

  private markRead(where: Prisma.NotificationWhereInput) {
    return this.prisma.notification.updateMany({
      where: { ...where, readAt: null },
      data: { readAt: new Date() },
    });
  }

  private own(
    actor: NotificationActor,
    userId: string,
  ): Prisma.NotificationWhereInput {
    return { userId, userType: USER_TYPES[actor] };
  }
}
