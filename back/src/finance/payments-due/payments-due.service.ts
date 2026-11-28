import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { dateColumn } from '../../catalog/common/app-days';
import { dateToString } from '../../catalog/common/values';
import { normalizePhone } from '../../common/phone/normalize-phone';
import {
  paginateOrAll,
  type PageRequest,
} from '../../common/pagination/paginate';
import { toApiRow } from '../../common/serialization/to-api-row';
import { isUuid } from '../../common/validation/is-uuid';
import { ruleFailure } from '../../common/validation/rule-failure';
import {
  FILE_STORAGE,
  type FileStorage,
  type UploadedFile,
} from '../../common/storage/file-storage';
import type { PaymentsDueToLessor } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  fixed2,
  LESSOR_PAYMENT_STATUS,
  lessorStatusKey,
} from '../finance-format';
import type { PaymentsDueToLessorDto } from './payments-due.dto';

const IMAGE_FOLDER = 'FinancialDepartment/PaymentsDueToLessor';

export const presentPaymentDue = (row: PaymentsDueToLessor) => ({
  ...toApiRow(row, ['date', 'invoiceStatus', 'amountPaid', 'remainingBalance']),
  date: row.date ? dateToString(row.date) : null,
  amount_paid: fixed2(row.amountPaid),
  remaining_balance: fixed2(row.remainingBalance),
  invoice_status: LESSOR_PAYMENT_STATUS[row.invoiceStatus],
});

/** Money WithU owes its lessors, and what it already paid out. */
@Injectable()
export class PaymentsDueService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  /** Payouts of one lessor; `status` is the status text of the old enum column. */
  async list(userId: string, status: string | undefined, page: PageRequest) {
    const invoiceStatus = status ? lessorStatusKey(status) : undefined;
    if (status && !invoiceStatus) {
      // An unknown status matched nothing in the old query.
      return paginateOrAll(
        () => Promise.resolve([]),
        () => Promise.resolve(0),
        page,
      );
    }
    const where = { userId, ...(invoiceStatus && { invoiceStatus }) };
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.paymentsDueToLessor.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            skip,
            take,
          })
        ).map(presentPaymentDue),
      () => this.prisma.paymentsDueToLessor.count({ where }),
      page,
    );
  }

  /** `null` when the payout is not the lessor's own. */
  async show(userId: string, id: string) {
    if (!isUuid(id)) {
      return null;
    }
    const row = await this.prisma.paymentsDueToLessor.findFirst({
      where: { id, userId },
      include: { paymentMethod: true },
    });
    if (!row) {
      return null;
    }
    const { paymentMethod, ...own } = row;
    return {
      ...presentPaymentDue(own),
      payment_method: paymentMethod && toApiRow(paymentMethod),
    };
  }

  /** What WithU still has to pay each lessor (admin overview). */
  allDelivered(page: PageRequest) {
    return paginateOrAll(
      async (skip, take) =>
        (
          await this.prisma.paymentsToDelivered.findMany({
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            skip,
            take,
          })
        ).map((row) => ({
          ...toApiRow(row, ['totalAmount', 'paidAmount', 'remainingAmount']),
          total_amount: fixed2(row.totalAmount),
          paid_amount: fixed2(row.paidAmount),
          remaining_amount: fixed2(row.remainingAmount),
        })),
      () => this.prisma.paymentsToDelivered.count(),
      page,
    );
  }

  /** Records a payout to a lessor; it cannot exceed what WithU owes (one atomic update). */
  async store(dto: PaymentsDueToLessorDto, file?: UploadedFile) {
    await this.checkReferences(dto);
    const image = file && (await this.storage.save(file, IMAGE_FOLDER));
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.paymentsToDelivered.updateMany({
          where: {
            userId: dto.user_id,
            remainingAmount: { gte: dto.amount_paid },
          },
          data: {
            remainingAmount: { decrement: dto.amount_paid },
            paidAmount: { increment: dto.amount_paid },
          },
        });
        if (count === 0) {
          throw new BadRequestException('reservations.cannot_add_payment');
        }
        return tx.paymentsDueToLessor.create({
          data: {
            userId: dto.user_id,
            paymentMethodId: dto.payment_method_id ?? null,
            description: dto.description ?? null,
            destination: dto.destination ?? null,
            phone: dto.phone ? normalizePhone(dto.phone) : null,
            date: dto.date ? dateColumn(dto.date.slice(0, 10)) : null,
            amountPaid: dto.amount_paid,
            remainingBalance: dto.remaining_balance,
            referenceNum: dto.reference_num,
            image: image ?? null,
            invoiceStatus:
              dto.remaining_balance === 0 ? 'paid_in_full' : 'partially_paid',
          },
        });
      });
      return presentPaymentDue(row);
    } catch (error) {
      if (image) {
        await this.storage.delete(image);
      }
      throw error;
    }
  }

  private async checkReferences(dto: PaymentsDueToLessorDto): Promise<void> {
    const [user, method] = await Promise.all([
      this.prisma.user.count({ where: { id: dto.user_id } }),
      dto.payment_method_id
        ? this.prisma.paymentMethod.count({
            where: { id: dto.payment_method_id },
          })
        : Promise.resolve(1),
    ]);
    const missing = [
      user === 0 && 'user_id',
      method === 0 && 'payment_method_id',
    ].filter((path): path is string => !!path);
    if (missing.length) {
      throw ruleFailure(missing, 'exists');
    }
  }
}
