import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BUSINESS_MORPH_TYPE,
  ORDINARY_MORPH_TYPE,
} from '../../common/morph-types';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { EnvironmentVariables } from '../../config/env.validation';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { Actor } from '../../auth/actor';

/** The account a price snapshot belongs to (a morph: business user or tenant). */
export interface SnapshotOwner {
  id: string;
  type: string;
}

/** Owner of an authenticated business or tenant account; other actors have none. */
export function ownerOf(actor: Actor, id: string): SnapshotOwner | null {
  if (actor === 'business') {
    return { id, type: BUSINESS_MORPH_TYPE };
  }
  return actor === 'ordinary' ? { id, type: ORDINARY_MORPH_TYPE } : null;
}

const PRICE_EXPIRED = 'The price is no longer valid. Please try again.';

/**
 * Price snapshots: the quote a booking is made from.
 *
 * - A snapshot made by a logged-in caller belongs to that caller and nobody else can use it.
 * - A snapshot made on the public route without a token has no owner. The first logged-in
 *   booker who presents its id claims it (the owner is set in one atomic update); after that
 *   it belongs to that booker only. The id is a random UUID, so it works as a capability.
 * - Every snapshot expires after `PRICE_SNAPSHOT_TTL_MINUTES`.
 */
@Injectable()
export class PriceSnapshotService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  /** Saves a snapshot and returns its id. */
  async save(
    details: Record<string, unknown>,
    owner: SnapshotOwner | null,
    now = new Date(),
  ): Promise<string> {
    const minutes = this.config.get('PRICE_SNAPSHOT_TTL_MINUTES', {
      infer: true,
    });
    const row = await this.prisma.reservationPrice.create({
      data: {
        priceDetails: details as Prisma.InputJsonObject,
        ownerId: owner?.id ?? null,
        ownerType: owner?.type ?? null,
        expiresAt: new Date(now.getTime() + minutes * 60_000),
      },
    });
    return row.id;
  }

  /**
   * Returns the details of a snapshot the caller may book from.
   * Fails like the old request validation: `exists` for an unknown id, a custom
   * message for an expired snapshot or one that belongs to someone else.
   */
  async consume(
    snapshotId: string,
    caller: SnapshotOwner,
    field = 'reservationPrice_id',
    now = new Date(),
  ): Promise<Record<string, unknown>> {
    const row = await this.prisma.reservationPrice.findUnique({
      where: { id: snapshotId },
    });
    if (!row) {
      throw this.failure(field, 'exists', 'The selected value is invalid.');
    }
    if (row.expiresAt.getTime() <= now.getTime()) {
      throw this.failure(field, 'custom', PRICE_EXPIRED);
    }
    const details = row.priceDetails as Record<string, unknown>;
    let owner: SnapshotOwner | null =
      row.ownerId && row.ownerType
        ? { id: row.ownerId, type: row.ownerType }
        : null;
    if (!owner) {
      if (await this.claim(row.id, caller)) {
        return details;
      }
      owner = await this.currentOwner(row.id);
    }
    if (owner?.id !== caller.id || owner.type !== caller.type) {
      throw this.failure(field, 'custom', PRICE_EXPIRED);
    }
    return details;
  }

  /** Deletes expired snapshots that no chat refers to; returns how many. */
  async purgeExpired(now = new Date()): Promise<number> {
    const { count } = await this.prisma.reservationPrice.deleteMany({
      where: { expiresAt: { lt: now }, unitsChats: { none: {} } },
    });
    return count;
  }

  /** Sets the owner only while the snapshot has none, so two bookers cannot both claim it. */
  private async claim(id: string, owner: SnapshotOwner): Promise<boolean> {
    const { count } = await this.prisma.reservationPrice.updateMany({
      where: { id, ownerId: null },
      data: { ownerId: owner.id, ownerType: owner.type },
    });
    return count === 1;
  }

  private async currentOwner(id: string): Promise<SnapshotOwner | null> {
    const row = await this.prisma.reservationPrice.findUnique({
      where: { id },
      select: { ownerId: true, ownerType: true },
    });
    return row?.ownerId && row.ownerType
      ? { id: row.ownerId, type: row.ownerType }
      : null;
  }

  private failure(path: string, rule: string, fallback: string) {
    return new ValidationFailedException([{ path, rule, args: {}, fallback }]);
  }
}
