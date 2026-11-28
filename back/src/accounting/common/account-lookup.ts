import { Injectable } from '@nestjs/common';
import { ruleFailure } from '../../common/validation/rule-failure';
import { isUuid } from '../../common/validation/is-uuid';
import { PrismaService } from '../../prisma/prisma.service';
import { Db } from './db';

/** An id from the request and the field it came from (for the error path). */
export interface IdAt {
  id: string;
  path: string;
}

/** Checks that referenced accounts exist and may be used by a business. */
@Injectable()
export class AccountLookup {
  constructor(private readonly prisma: PrismaService) {}

  /** Laravel `exists:account_trees,id`, narrowed to the business' own accounts and the shared ones. */
  async assertUsable(
    userId: string,
    refs: readonly IdAt[],
    db: Pick<Db, 'accountTree'> = this.prisma,
  ): Promise<void> {
    if (!refs.length) return;
    const valid = refs.filter((ref) => isUuid(ref.id));
    const found = await db.accountTree.findMany({
      where: {
        id: { in: valid.map((ref) => ref.id) },
        OR: [{ userId }, { userId: null }],
        deletedAt: null,
      },
      select: { id: true },
    });
    const ok = new Set(found.map((row) => row.id));
    const bad = refs.filter((ref) => !ok.has(ref.id));
    if (bad.length) {
      throw ruleFailure(
        bad.map((ref) => ref.path),
        'exists',
      );
    }
  }
}
