import { Injectable } from '@nestjs/common';
import { localToday } from '../../catalog/common/app-days';
import { customFailure, ruleKeyFailure } from '../../catalog/common/failures';
import { money, sum } from '../../common/money';
import { MessagedResponse } from '../../common/http/response-message.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import { paginateOrAll } from '../../common/pagination/paginate';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import type { ValidationIssue } from '../../common/validation/validation-failed.exception';
import {
  BUSINESS_MORPH_TYPE,
  ORDINARY_MORPH_TYPE,
} from '../../common/morph-types';
import type { Prisma, Reservation } from '../../generated/prisma/client';
import { dbDateTime } from '../../infra/http/resource-format';
import { NotificationsService } from '../../notifications/notifications.service';
import { HOLDING_STATUSES } from '../../pricing/calculator/availability.service';
import { PrismaService } from '../../prisma/prisma.service';
import { presentBusiness, presentOrdinary } from '../../users/user.presenter';
import { ReservationCheckout } from '../booking/reservation-checkout.service';
import { UNITS_TAKEN } from '../booking/booking-request-checks';
import {
  ACCEPTED_RESERVATION,
  aboutReservation,
  type Outbox,
} from '../common/reservation-messages';
import {
  ReservationQueries,
  type ReservationScope,
} from '../queries/reservation-queries.service';
import {
  isOverdue,
  overdueWhere,
  paymentDueFrom,
} from '../common/payment-deadline';
import { cancellationBlocker } from './cancellation-rules';
import { CancelReservationService } from './cancel-reservation.service';
import type {
  BookingGiftDto,
  CancellationDto,
  CompleteReservationDto,
  HandleCancellationDto,
} from './lifecycle.dto';

type Db = Prisma.TransactionClient;

const NOT_OWNED = 'The attribute does not belong to the authenticated user';
export const DELETE_NOT_CANCELLED =
  'Only a cancelled reservation can be deleted. Cancel it first.';
/** Why the lessor cannot accept a request (translated keys of `validation.json`). */
export const ACCEPT_TIME_PASSED =
  'The reservation cannot be accepted because the time has passed.';
export const ACCEPT_NOT_PENDING = 'The reservation cannot be accepted.';

export interface Canceller {
  actor: 'business' | 'ordinary';
  id: string;
}

const fail = (path: string, message: string) => customFailure(path, message);
const notOwned = (path: string) => ruleKeyFailure(path, 'not_owned', NOT_OWNED);
const missing = (path: string) => ruleFailure(path, 'exists');

/** What lessors, tenants and the admin do with an existing reservation. */
@Injectable()
export class ReservationActions {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queries: ReservationQueries,
    private readonly cancellation: CancelReservationService,
    private readonly checkout: ReservationCheckout,
    private readonly notifications: NotificationsService,
  ) {}

  /** Soft-deletes the lessor's own reservation; null when it is not theirs. */
  async remove(lessorId: string, id: string): Promise<true | null> {
    const found = isUuid(id)
      ? await this.prisma.reservation.updateMany({
          where: { id, userId: lessorId, deletedAt: null },
          data: { deletedAt: new Date() },
        })
      : { count: 0 };
    return found.count > 0 ? true : null;
  }

  /**
   * The lessor's delete (business route): only a cancelled booking can be deleted (soft delete).
   * Null when it is not the lessor's; a booking that is not cancelled is refused.
   */
  removeCancelled(lessorId: string, id: string): Promise<true | null> {
    return this.softDeleteCancelled(id, { userId: lessorId });
  }

  /** The admin's delete: the lessor's rule (only a cancelled booking, soft delete) for any booking. */
  removeCancelledAsAdmin(id: string): Promise<true | null> {
    return this.softDeleteCancelled(id, {});
  }

  /**
   * The admin cancels a booking now: the same cancellation as accepting a cancellation request
   * (units freed, promotions given back, invoices returned with no refund lines, the tenant and
   * the lessor told). Null for an unknown id; an already cancelled booking is refused.
   */
  async cancelAsAdmin(id: string): Promise<true | null> {
    const found = isUuid(id)
      ? await this.prisma.reservation.findFirst({
          where: { id, deletedAt: null },
          select: { status: true },
        })
      : null;
    if (!found) {
      return null;
    }
    if (found.status === 'cancel') {
      throw fail(
        'reservation_status_cancel',
        'The reservation has already been canceled.',
      );
    }
    const outbox: Outbox = [];
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM reservations WHERE id = ${id}::uuid FOR UPDATE`;
      await this.cancellation.cancel(tx, [id], outbox);
    });
    await this.send(outbox);
    return true;
  }

  /** The lessor accepts a request: the tenant can now pay (old `accept`). */
  async accept(lessorId: string, id: string): Promise<true> {
    const outbox: Outbox = [];
    await this.prisma.$transaction(async (tx) => {
      const reservation = await this.lock(tx, id);
      if (!reservation) {
        throw missing('id');
      }
      if (reservation.userId !== lessorId) {
        throw notOwned('id');
      }
      if (reservation.from && reservation.from.getTime() < Date.now()) {
        throw ruleKeyFailure(
          'id',
          'reservation_accept_time_passed',
          ACCEPT_TIME_PASSED,
        );
      }
      if (reservation.status !== 'pending') {
        throw ruleKeyFailure(
          'id',
          'reservation_accept_not_pending',
          ACCEPT_NOT_PENDING,
        );
      }
      await this.requireFree(tx, reservation);
      // The tenant's time to pay starts now (../common/payment-deadline.ts).
      await tx.reservation.update({
        where: { id },
        data: {
          status: 'payment_pending',
          paymentDueAt: paymentDueFrom(new Date()),
        },
      });
      if (reservation.userOrdinaryId) {
        outbox.push(
          aboutReservation(
            id,
            { actor: 'ordinary', userId: reservation.userOrdinaryId },
            {
              title: ACCEPTED_RESERVATION.title,
              body: ACCEPTED_RESERVATION.body(reservation.uniqueId),
            },
          ),
        );
      }
    });
    await this.send(outbox);
    return true;
  }

  /** The tenant pays an accepted (or still unpaid) reservation: opens an online checkout. */
  async complete(tenantId: string, id: string, dto: CompleteReservationDto) {
    const reservation = isUuid(id)
      ? await this.prisma.reservation.findFirst({
          where: { id, deletedAt: null },
        })
      : null;
    if (!reservation) {
      throw missing('id');
    }
    if (reservation.userOrdinaryId !== tenantId) {
      throw notOwned('id');
    }
    const details = (reservation.priceCalculationDetails ?? {}) as {
      partial_amount?: number;
      details_unit_prices?: { deposit?: number }[];
    };
    this.requireCompletable(
      reservation,
      dto,
      details.details_unit_prices?.[0]?.deposit,
    );
    this.checkout.checkReturnUrl(dto.return_url);
    const amount = dto.received_amount_tenant
      ? money(reservation.finalPrice)
      : money(details.partial_amount);
    return this.checkout.start(
      reservation.id,
      reservation.uniqueId,
      amount,
      dto.return_url,
    );
  }

  /** Gives the reservation to another tenant account (created from the phone when it is new). */
  async gift(tenantId: string, dto: BookingGiftDto): Promise<true> {
    const reservation = isUuid(dto.id)
      ? await this.prisma.reservation.findFirst({
          where: { id: dto.id, deletedAt: null },
        })
      : null;
    if (!reservation) {
      throw missing('id');
    }
    if (reservation.userOrdinaryId !== tenantId) {
      throw notOwned('id');
    }
    if (reservation.giftedToUserOrdinaryId) {
      throw fail(
        'id',
        'The reservation cannot be gifted because it has already been gifted to someone else.',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.userOrdinary.findUnique({
        where: { phone: dto.phone },
      });
      const receiver = existing ?? (await this.createReceiver(tx, dto));
      await tx.reservation.update({
        where: { id: reservation.id },
        data: { giftedToUserOrdinaryId: receiver.id },
      });
    });
    return true;
  }

  /**
   * Cancels a reservation now, or files a cancellation request for the lessor / admin.
   * Answers with the caller's reservation list, like the old route.
   */
  async cancel(
    caller: Canceller,
    reservationId: string,
    isRequest: boolean,
    dto: CancellationDto,
    page: PageRequest,
  ) {
    const lines = dto.payment_methods ?? undefined;
    const reservation = await this.loadForCancel(
      caller,
      reservationId,
      dto,
      isRequest,
    );
    const outbox: Outbox = [];
    await this.prisma.$transaction(async (tx) => {
      if (isRequest) {
        await tx.cancellationRequest.create({
          data: {
            reason: dto.reason ?? null,
            requesterType:
              caller.actor === 'business'
                ? BUSINESS_MORPH_TYPE
                : ORDINARY_MORPH_TYPE,
            requesterId: caller.id,
            reservationId: reservation.id,
          },
        });
        return;
      }
      await tx.$queryRaw`SELECT id FROM reservations WHERE id = ${reservation.id}::uuid FOR UPDATE`;
      const before = await tx.reservation.findUniqueOrThrow({
        where: { id: reservation.id },
        select: { status: true },
      });
      const other = this.otherSide(caller, reservation);
      await this.cancellation.cancel(tx, [reservation.id], outbox, {
        notify: other,
        payments: lines,
      });
      // The lessor cancelling a request that still waits for them is a refusal: kept with its
      // optional reason, so both sides can tell it from other cancellations.
      if (caller.actor === 'business' && before.status === 'pending') {
        await tx.reservation.update({
          where: { id: reservation.id },
          data: {
            refusedAt: new Date(),
            refusalReason: dto.reason?.trim() || null,
          },
        });
      }
    });
    await this.send(outbox);
    const scope: ReservationScope = { kind: caller.actor, id: caller.id };
    return new MessagedResponse(
      isRequest
        ? 'The cancellation request has been submitted successfully.'
        : 'The reservation has been successfully canceled',
      await this.queries.list(scope, {}, page),
    );
  }

  /** Cancellation requests with the account that asked (admin). */
  async cancellationRequests(status: string | undefined, page: PageRequest) {
    const valid = ['pending', 'accepted', 'rejected'];
    const where: Prisma.CancellationRequestWhereInput =
      status && !valid.includes(status)
        ? { id: { in: [] } }
        : status
          ? { status: status as never }
          : {};
    return paginateOrAll(
      async (skip, take) => {
        const rows = await this.prisma.cancellationRequest.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take,
        });
        return Promise.all(
          rows.map(async (row) => ({
            id: row.id,
            reason: row.reason,
            status: row.status,
            requester: await this.requesterOf(
              row.requesterType,
              row.requesterId,
            ),
          })),
        );
      },
      () => this.prisma.cancellationRequest.count({ where }),
      page,
    );
  }

  /** The admin accepts (cancelling the reservation) or rejects a cancellation request. */
  async handleCancellation(dto: HandleCancellationDto): Promise<true> {
    const request = isUuid(dto.id)
      ? await this.prisma.cancellationRequest.findUnique({
          where: { id: dto.id },
        })
      : null;
    if (!request) {
      throw missing('id');
    }
    const outbox: Outbox = [];
    await this.prisma.$transaction(async (tx) => {
      await tx.cancellationRequest.update({
        where: { id: request.id },
        data: { status: dto.status },
      });
      if (dto.status === 'accepted') {
        await tx.$queryRaw`SELECT id FROM reservations WHERE id = ${request.reservationId}::uuid FOR UPDATE`;
        await this.cancellation.cancel(tx, [request.reservationId], outbox);
      }
    });
    await this.send(outbox);
    return true;
  }

  /**
   * Cancels the bookings whose payment deadline is `now` or earlier (the job every 15 minutes;
   * the deadline: ../common/payment-deadline.ts). Each one is read again under its lock, so a
   * booking paid in the meantime is left alone.
   */
  async cancelUnpaid(now = new Date()): Promise<number> {
    const stale = await this.prisma.reservation.findMany({
      where: overdueWhere(now),
      select: { id: true },
    });
    let cancelled = 0;
    for (const { id } of stale) {
      const outbox: Outbox = [];
      await this.prisma.$transaction(async (tx) => {
        const locked = await this.lock(tx, id);
        if (!locked || !isOverdue(locked, now)) return;
        cancelled += (await this.cancellation.cancel(tx, [id], outbox)).length;
      });
      await this.send(outbox);
    }
    return cancelled;
  }

  // --- helpers

  /** Soft-deletes a cancelled reservation matching `owner`; null when there is none, refused when not cancelled. */
  private async softDeleteCancelled(
    id: string,
    owner: Prisma.ReservationWhereInput,
  ): Promise<true | null> {
    const found = isUuid(id)
      ? await this.prisma.reservation.findFirst({
          where: { id, deletedAt: null, ...owner },
          select: { status: true },
        })
      : null;
    if (!found) {
      return null;
    }
    if (found.status !== 'cancel') {
      throw fail('id', DELETE_NOT_CANCELLED);
    }
    const { count } = await this.prisma.reservation.updateMany({
      where: { id, deletedAt: null, status: 'cancel', ...owner },
      data: { deletedAt: new Date() },
    });
    return count > 0 ? true : null;
  }

  private async loadForCancel(
    caller: Canceller,
    id: string,
    dto: CancellationDto,
    isRequest: boolean,
  ): Promise<Reservation> {
    const found = isUuid(id)
      ? await this.prisma.reservation.findFirst({
          where: { id, deletedAt: null },
          include: { cancellationRequests: true },
        })
      : null;
    const column = caller.actor === 'business' ? 'userId' : 'userOrdinaryId';
    // Only the caller's own reservation is looked at: amounts, status and source of another
    // one never shape the answer.
    const reservation = found && found[column] === caller.id ? found : null;
    const lines = dto.payment_methods ?? [];
    if (reservation) {
      if (
        sum(lines.map((line) => line.amount ?? 0)).gt(
          reservation.receivedAmount,
        )
      ) {
        throw fail(
          'total_payments_error',
          'The payment amount must be less than or equal to the received amount.',
        );
      }
      if (reservation.status === 'cancel') {
        throw fail(
          'reservation_status_cancel',
          'The reservation has already been canceled.',
        );
      }
      if (
        reservation.cancellationRequests.some(
          (item) => item.requesterId === caller.id,
        )
      ) {
        throw fail(
          'is_requested_by_cancellation_request',
          'A cancellation request has already been submitted for this reservation..',
        );
      }
    }
    const issues: ValidationIssue[] = [];
    if (!reservation) {
      // A lessor gets the unknown-id answer for another lessor's reservation; a tenant keeps
      // the old "does not belong" message.
      issues.push(
        ...(found && caller.actor === 'ordinary'
          ? notOwned('id')
          : missing('id')
        ).issues,
      );
    } else {
      const blocker = await this.blocker(caller, reservation, isRequest);
      if (blocker) issues.push(...fail('id', blocker).issues);
      if (
        !dto.payment_methods &&
        reservation.reservationSource === 'reception' &&
        reservation.status === 'accept' &&
        caller.actor === 'business'
      ) {
        issues.push(
          ...fail('payment_methods', 'The payment method is required.').issues,
        );
      }
    }
    issues.push(...(await this.lineIssues(caller, lines)));
    if (isRequest && !dto.reason) {
      issues.push(
        ...ruleKeyFailure(
          'reason',
          'required_if',
          'The reason field is required when cancellation request is true.',
          {
            other: 'cancellation request',
            value: 'true',
          },
        ).issues,
      );
    }
    if (issues.length || !reservation) {
      throw new ValidationFailedException(issues);
    }
    return reservation;
  }

  private async blocker(
    caller: Canceller,
    reservation: Reservation,
    isRequest: boolean,
  ) {
    const terms = await this.prisma.termsConditionsUser.findUnique({
      where: { userId: reservation.userId ?? '' },
    });
    return cancellationBlocker({
      status: reservation.status,
      source: reservation.reservationSource ?? 'with_u',
      startDay: dbDateTime(reservation.from)?.slice(0, 10) ?? '',
      today: localToday(),
      terms,
      isRequest,
      actor: caller.actor,
    });
  }

  private async lineIssues(
    caller: Canceller,
    lines: NonNullable<CancellationDto['payment_methods']>,
  ): Promise<ValidationIssue[]> {
    const issues: ValidationIssue[] = [];
    for (const [index, line] of lines.entries()) {
      const known = isUuid(line.id)
        ? await this.prisma.paymentMethod.count({ where: { id: line.id } })
        : 0;
      if (!known) issues.push(...missing(`payment_methods.${index}.id`).issues);
      if (line.bank_id) {
        const bank = isUuid(line.bank_id)
          ? await this.prisma.bankAccount.findUnique({
              where: { id: line.bank_id },
            })
          : null;
        const path = `payment_methods.${index}.bank_id`;
        if (!bank) issues.push(...missing(path).issues);
        else if (caller.actor === 'business' && bank.userId !== caller.id) {
          issues.push(...notOwned(path).issues);
        }
      }
    }
    return issues;
  }

  /** Who hears about a cancellation: the tenant when the lessor cancels, the lessor otherwise. */
  private otherSide(caller: Canceller, reservation: Reservation) {
    return caller.actor === 'business'
      ? reservation.userOrdinaryId
        ? { actor: 'ordinary' as const, userId: reservation.userOrdinaryId }
        : undefined
      : reservation.userId
        ? { actor: 'business' as const, userId: reservation.userId }
        : undefined;
  }

  private requireCompletable(
    reservation: Reservation,
    dto: CompleteReservationDto,
    deposit: number | undefined,
  ): void {
    const message =
      reservation.status !== 'payment_pending'
        ? 'The reservation is no longer available for completion.'
        : this.hasEnded(reservation)
          ? 'The reservation period has ended. Completion is no longer possible because the reservation time has already passed.'
          : null;
    const issues = [
      ...(message ? fail('id', message).issues : []),
      ...(!dto.received_amount_tenant && !deposit
        ? fail(
            'received_amount_tenant',
            'A deposit payment is not allowed; the total amount must be paid.',
          ).issues
        : []),
    ];
    if (issues.length) {
      throw new ValidationFailedException(issues);
    }
  }

  private hasEnded(reservation: Reservation): boolean {
    const end = reservation.to?.getTime() ?? 0;
    const now = Date.now();
    // A day booking ends at the start of today; an hourly one at the current time.
    return reservation.rentType === 'day'
      ? end <= Date.parse(`${localToday()}T00:00:00+03:00`)
      : end <= now;
  }

  private async createReceiver(tx: Db, dto: BookingGiftDto) {
    const taken = await tx.userOrdinary.count({
      where: { identityResidence: dto.identity_residence },
    });
    if (taken) {
      throw ruleKeyFailure(
        'identity_residence',
        'unique',
        'The identity residence has already been taken.',
      );
    }
    return tx.userOrdinary.create({
      data: {
        username: dto.username,
        companyName: dto.company_name,
        phone: dto.phone,
        identityResidence: dto.identity_residence,
      },
    });
  }

  /** Locks a reservation row for the rest of the transaction and reads it. */
  private async lock(tx: Db, id: string): Promise<Reservation | null> {
    if (!isUuid(id)) {
      return null;
    }
    await tx.$queryRaw`SELECT id FROM reservations WHERE id = ${id}::uuid FOR UPDATE`;
    return tx.reservation.findFirst({ where: { id, deletedAt: null } });
  }

  /** The units of an accepted request must still be free of confirmed or waiting-for-payment bookings. */
  private async requireFree(tx: Db, reservation: Reservation): Promise<void> {
    const own = await tx.reservedUnit.findMany({
      where: { reservationId: reservation.id },
    });
    const taken = await tx.reservedUnit.count({
      where: {
        reservationId: { not: reservation.id },
        OR: own.map((unit) => ({
          unitId: unit.unitId,
          from: { lte: unit.to ?? undefined },
          to: { gte: unit.from ?? undefined },
        })),
        reservation: {
          is: { deletedAt: null, status: { in: [...HOLDING_STATUSES] } },
        },
      },
    });
    if (own.length && taken > 0) {
      throw ruleKeyFailure('id', 'reservation_units_taken', UNITS_TAKEN);
    }
  }

  private async requesterOf(type: string, id: string) {
    if (type === BUSINESS_MORPH_TYPE) {
      const user = await this.prisma.user.findUnique({ where: { id } });
      return user && presentBusiness(user);
    }
    const user = await this.prisma.userOrdinary.findUnique({ where: { id } });
    return user && presentOrdinary(user);
  }

  private send(outbox: Outbox): Promise<unknown> {
    return Promise.all(
      outbox.map((message) => this.notifications.notify(message)),
    );
  }
}
