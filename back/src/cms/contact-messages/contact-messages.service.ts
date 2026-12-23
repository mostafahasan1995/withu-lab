import { Injectable } from '@nestjs/common';
import { paginate, type PageRequest } from '../../common/pagination/paginate';
import type { ContactMessage } from '../../generated/prisma/client';
import { isId, notFoundData } from '../../infra/http/problems';
import { PrismaService } from '../../prisma/prisma.service';
import {
  contactMessageColumns,
  contactMessageWhere,
  presentContactMessage,
  type ContactMessageFilters,
} from './contact-message-content';
import { SendContactMessageDto } from './contact-message.dto';

/**
 * Messages of the website's contact form: anyone sends one; the admin lists them (newest
 * first), opens one (which marks it read) and deletes them.
 */
@Injectable()
export class ContactMessagesService {
  constructor(private readonly prisma: PrismaService) {}

  async send(dto: SendContactMessageDto) {
    const row = await this.prisma.contactMessage.create({
      data: contactMessageColumns(dto),
    });
    return presentContactMessage(row);
  }

  list(page: PageRequest, filters: ContactMessageFilters) {
    const where = contactMessageWhere(filters);
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.contactMessage.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip,
            take,
          })
        ).map(presentContactMessage),
      () => this.prisma.contactMessage.count({ where }),
      page,
    );
  }

  /** One message; the first time it is opened it becomes read. */
  async show(id: string) {
    const row = await this.require(id);
    if (row.readAt) {
      return presentContactMessage(row);
    }
    return presentContactMessage(
      await this.prisma.contactMessage.update({
        where: { id },
        data: { readAt: new Date() },
      }),
    );
  }

  async remove(id: string): Promise<true> {
    await this.require(id);
    await this.prisma.contactMessage.delete({ where: { id } });
    return true;
  }

  /** The message `id`, else 404 "not found data". */
  private async require(id: string): Promise<ContactMessage> {
    const row = isId(id)
      ? await this.prisma.contactMessage.findUnique({ where: { id } })
      : null;
    if (!row) {
      throw notFoundData();
    }
    return row;
  }
}
