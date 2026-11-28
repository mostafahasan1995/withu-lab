import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Db, inTransaction } from '../common/db';
import {
  JournalLineInput,
  journalAmount,
  normalizeBalancedLines,
  NormalizedLine,
} from './journal-balance';

export interface NewJournal {
  userId: string;
  date: Date;
  description?: string | null;
  file?: string | null;
  type?: 'manual' | 'easy';
  source?: { type: string; id: string };
  lines: readonly JournalLineInput[];
}

/**
 * Every journal write goes through here (manual journals and automatic entries),
 * so the balance rule is enforced once.
 */
@Injectable()
export class JournalLedger {
  constructor(private readonly prisma: PrismaService) {}

  create(input: NewJournal, tx?: Db) {
    const lines = normalizeBalancedLines(input.lines);
    return inTransaction(this.prisma, tx, async (db) => {
      const journal = await db.journal.create({
        data: {
          userId: input.userId,
          type: input.type ?? 'manual',
          date: input.date,
          amount: journalAmount(lines),
          description: input.description ?? null,
          file: input.file ?? null,
          sourceType: input.source?.type ?? null,
          sourceId: input.source?.id ?? null,
        },
      });
      await this.insertLines(db, journal.id, lines);
      return journal;
    });
  }

  /** Replaces all lines of a journal (and its amount); the new lines must balance. */
  replaceLines(
    journalId: string,
    lines: readonly JournalLineInput[],
    tx?: Db,
  ): Promise<void> {
    const normalized = normalizeBalancedLines(lines);
    return inTransaction(this.prisma, tx, async (db) => {
      await db.accountTreeJournal.deleteMany({ where: { journalId } });
      await this.insertLines(db, journalId, normalized);
      await db.journal.update({
        where: { id: journalId },
        data: { amount: journalAmount(normalized) },
      });
    });
  }

  private async insertLines(
    db: Db,
    journalId: string,
    lines: readonly NormalizedLine[],
  ): Promise<void> {
    // Distinct creation times keep the lines in the order they were sent.
    const start = Date.now();
    await db.accountTreeJournal.createMany({
      data: lines.map((line, index) => ({
        journalId,
        accountTreeId: line.accountTreeId,
        debit: line.debit,
        credit: line.credit,
        comment: line.comment ?? null,
        costCenterId: line.costCenterId ?? null,
        createdAt: new Date(start + index),
      })),
    });
  }
}
