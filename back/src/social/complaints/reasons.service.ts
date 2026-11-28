import { Injectable } from '@nestjs/common';
import { toApiRow } from '../../common/serialization/to-api-row';
import { isId, notFoundData, problem } from '../../infra/http/problems';
import { PrismaService } from '../../prisma/prisma.service';
import { TIMESTAMPS } from '../social-support';

/** The old routes had no validation: a name that is not text made the query fail (500). */
function requireName(name: unknown): string {
  if (typeof name !== 'string' && typeof name !== 'number') {
    throw problem();
  }
  return String(name);
}

@Injectable()
export class ReasonsService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const reasons = await this.prisma.reasonComplaint.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return reasons.map((reason) => toApiRow(reason, TIMESTAMPS));
  }

  async add(name: unknown) {
    const reason = await this.prisma.reasonComplaint.create({
      data: { name: requireName(name) },
    });
    return toApiRow(reason, TIMESTAMPS);
  }

  async update(id: string, name: unknown) {
    await this.require(id);
    const reason = await this.prisma.reasonComplaint.update({
      where: { id },
      data: { name: requireName(name) },
    });
    return toApiRow(reason, TIMESTAMPS);
  }

  async remove(id: string) {
    const reason = await this.require(id);
    await this.prisma.reasonComplaint.delete({ where: { id } });
    return toApiRow(reason, TIMESTAMPS);
  }

  private async require(id: string) {
    const reason = isId(id)
      ? await this.prisma.reasonComplaint.findUnique({ where: { id } })
      : null;
    if (!reason) {
      throw notFoundData();
    }
    return reason;
  }
}
