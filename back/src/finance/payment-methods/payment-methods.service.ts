import { Injectable } from '@nestjs/common';
import { customFailure } from '../../catalog/common/failures';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import { paginate, type PageRequest } from '../../common/pagination/paginate';
import { toApiRow } from '../../common/serialization/to-api-row';
import { PrismaService } from '../../prisma/prisma.service';

/** Payment methods a lessor can take in the booking form. */
const BOOKING_METHODS = ['Bank', 'Cash', 'Network', 'DeferredPayment'];
const PAGE_SIZE = 8;

@Injectable()
export class PaymentMethodsService {
  constructor(private readonly prisma: PrismaService) {}

  /** `payment_methods`, always 8 per page (the old code ignored `per_page`). */
  list(page: PageRequest) {
    return paginate(
      async (skip, take) =>
        (
          await this.prisma.paymentMethod.findMany({
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            skip,
            take,
          })
        ).map((row) => toApiRow(row)),
      () => this.prisma.paymentMethod.count(),
      { ...page, perPage: PAGE_SIZE },
    );
  }

  /** Booking-form data; the lessor needs a linked bank and network account first (old `GetRequest`). */
  async forBooking(userId: string) {
    await this.requireLinkedBanks(userId);
    const [paymentMethods, banks] = await Promise.all([
      this.prisma.paymentMethod.findMany({
        where: { name: { in: BOOKING_METHODS } },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.bankAccount.findMany({
        where: { userId, deletedAt: null },
        select: { id: true, accountName: true, bankName: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    return {
      paymentMethods,
      // `bank_name` is new (the bank of the account, e.g. for the web booking form).
      banks: banks.map(({ id, accountName, bankName }) => ({
        id,
        account_name: accountName,
        bank_name: bankName,
      })),
    };
  }

  private async requireLinkedBanks(userId: string): Promise<void> {
    const linked = (column: 'accountTreeBank' | 'accountTreeNetwork') =>
      this.prisma.bankAccount
        .count({ where: { userId, deletedAt: null, [column]: { not: null } } })
        .then((count) => count > 0);
    const [bank, network] = await Promise.all([
      linked('accountTreeBank'),
      linked('accountTreeNetwork'),
    ]);
    const failures = [
      bank ||
        customFailure(
          'has_bank',
          'The user must have at least one bank linked to the bank transfer payment method and the account tree.',
        ),
      network ||
        customFailure(
          'has_network_bank',
          'The user must have at least one bank linked to the network payment method and the account tree.',
        ),
    ].flatMap((item) => (item === true ? [] : item.issues));
    if (failures.length) {
      throw new ValidationFailedException(failures);
    }
  }
}
