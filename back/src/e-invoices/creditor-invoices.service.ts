import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { toDateOnly } from '../accounting/common/validators';
import { JournalPostingService } from '../accounting/posting/journal-posting.service';
import { CREDITOR_E_INVOICE_MORPH_TYPE } from '../common/morph-types';
import { toAppDateTime } from '../common/serialization/app-time';
import { PrismaService } from '../prisma/prisma.service';
import { ZatcaDocumentService } from '../zatca/documents/zatca-document.service';
import type { CreditInvoiceDto } from './dto/invoice.dto';
import { presentCreditNote } from './e-invoice-presenter';
import { InvoiceLinesService } from './invoice-lines.service';
import {
  applyTotalDiscount,
  calculateInvoiceTotals,
  type DiscountType,
} from './invoice-pricing';
import { InvoiceRequestChecks } from './invoice-request-checks';

/** Credit notes (returned sales invoices). */
@Injectable()
export class CreditorInvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly checks: InvoiceRequestChecks,
    private readonly lines: InvoiceLinesService,
    private readonly posting: JournalPostingService,
    private readonly zatca: ZatcaDocumentService,
  ) {}

  async store(userId: string, dto: CreditInvoiceDto) {
    const { original } = await this.checks.credit(userId, dto);
    if (!dto.items?.length || !original) {
      throw new InternalServerErrorException('infra.some_problem');
    }
    const discountType = (dto.discount_type ?? null) as DiscountType | null;
    // The old code never passes `discount` to the totals: only the credit note's own discount applies.
    const totals = calculateInvoiceTotals(
      await this.lines.price(userId, dto.items),
      0,
      discountType,
    );
    const discountPercent =
      Number(dto.discount_percent) > 0 ? dto.discount_percent : 0;
    const discounted = applyTotalDiscount(
      totals.totalIncludingVat,
      discountPercent,
      discountType,
    );
    const today = toDateOnly(toAppDateTime(new Date()));

    const { note, issued } = await this.prisma.$transaction(async (tx) => {
      const created = await tx.creditorEInvoice.create({
        data: {
          electronicInvoiceId: original.id,
          date: today,
          totalTaxable: totals.totalTaxable,
          totalVat: totals.totalVat,
          totalIncludingVat: totals.totalIncludingVat,
          userId,
          discountPercent: dto.discount_percent ?? 0,
          discountAmount: discounted.discountAmount,
          finalPriceAfterDiscount: discounted.finalPriceAfterDiscount,
          ...(discountType ? { discountType } : {}),
        },
      });
      await tx.electronicInvoiceProduct.createMany({
        data: await this.lines.rows(dto.items ?? [], {
          type: CREDITOR_E_INVOICE_MORPH_TYPE,
          id: created.id,
          returnOf: original.id,
        }),
      });
      // Old behaviour kept: a returned line still takes its quantity out of the stock.
      await this.lines.decrementStock(tx, userId, dto.items ?? []);
      await this.posting.postReturnedEInvoice(
        {
          userId,
          sourceId: created.id,
          date: created.date,
          description: `Credit note ${created.uniqueId ?? ''}`.trim(),
          totalTaxable: created.totalTaxable,
          totalVat: created.totalVat,
          totalIncludingVat: created.totalIncludingVat,
        },
        tx,
      );
      return {
        note: created,
        issued: await this.zatca.issueForCreditNote(tx, created.id),
      };
    });
    await this.zatca.enqueue(issued);
    return presentCreditNote(note);
  }
}
