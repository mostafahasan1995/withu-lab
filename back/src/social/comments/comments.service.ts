import { Injectable } from '@nestjs/common';
import { toApiRow } from '../../common/serialization/to-api-row';
import { ruleFailure } from '../../common/validation/rule-failure';
import { isId } from '../../infra/http/problems';
import { PrismaService } from '../../prisma/prisma.service';
import { EXPERIENCE_MORPH_TYPE } from '../../experiences/experience-morph-type';
import { UNIT_MORPH_TYPE, today } from '../social-support';
import { ExperienceCommentDto, UnitCommentDto } from './comment.dto';

@Injectable()
export class CommentsService {
  constructor(private readonly prisma: PrismaService) {}

  async addToUnit(tenantId: string, dto: UnitCommentDto) {
    const unit = isId(dto.unit_id)
      ? await this.prisma.unit.count({ where: { id: dto.unit_id } })
      : 0;
    if (!unit) {
      throw ruleFailure('unit_id', 'exists');
    }
    const comment = await this.prisma.comment.create({
      data: {
        body: dto.body,
        commentableType: UNIT_MORPH_TYPE,
        commentableId: dto.unit_id,
        userOrdinaryId: tenantId,
        date: today(),
      },
    });
    return toApiRow(comment, [
      'commentableId',
      'commentableType',
      'userOrdinaryId',
    ]);
  }

  /** Returns true, like the old route (the comment itself is not returned). */
  async addToExperience(
    tenantId: string,
    dto: ExperienceCommentDto,
  ): Promise<true> {
    const experience = isId(dto.exciting_experience_id)
      ? await this.prisma.excitingExperience.count({
          where: { id: dto.exciting_experience_id },
        })
      : 0;
    if (!experience) {
      throw ruleFailure('exciting_experience_id', 'exists');
    }
    await this.prisma.comment.create({
      data: {
        body: dto.body,
        commentableType: EXPERIENCE_MORPH_TYPE,
        commentableId: dto.exciting_experience_id,
        userOrdinaryId: tenantId,
        date: today(),
      },
    });
    return true;
  }

  /** Every comment of every tenant (old behaviour of `getAllComments`). */
  async all() {
    const comments = await this.prisma.comment.findMany({
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
    return comments.map((comment) => ({
      body: comment.body,
      date: comment.date.toISOString().slice(0, 10),
      // The old code read `first_name`, a column tenants do not have.
      user_first_name: null,
    }));
  }
}
