import { Injectable } from '@nestjs/common';
import { isUuid } from '../common/validation/is-uuid';
import {
  ValidationFailedException,
  type ValidationIssue,
} from '../common/validation/validation-failed.exception';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreditInvoiceDto,
  PaymentLineDto,
  Scalar,
  StoreInvoiceDto,
} from './dto/invoice.dto';

const TAX_NUMBER = /^3\d{13}3$/;
const TAX_NUMBER_TEXT =
  'الرقم الضريبي يجب أن يكون مكونًا من 15 رقمًا، وأن يبدأ وينتهي بالرقم 3.';
const NOT_OWNED =
  'The selected record does not belong to the authenticated user.';
const NO_STOCK = 'المنتج المحدد لا يحتوي على كمية كافية للبيع.';

/** PHP `empty()`: what the old `!$this->input(...)` checks treat as missing. */
export const isEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  value === 0 ||
  value === '0' ||
  value === false;

export interface CheckedPaymentLine {
  id: string;
  amount?: Scalar;
  bank_id?: Scalar;
  /** Name of the payment method (Bank, Cash, ...). */
  name: string | null;
}

/** Collects the issues of the old request closures so they are reported together. */
class Issues {
  readonly list: ValidationIssue[] = [];

  add(path: string, rule: string, fallback: string, args = {}) {
    this.list.push({ path, rule, args, fallback });
  }

  custom(path: string, message: string) {
    this.add(path, 'custom', message);
  }

  throwIfAny() {
    if (this.list.length > 0) throw new ValidationFailedException(this.list);
  }
}

/** The checks of the old `ElectronicInvoiceRequest` and `CreditorEInvoiceRequest` that need the database. */
@Injectable()
export class InvoiceRequestChecks {
  constructor(private readonly prisma: PrismaService) {}

  async store(userId: string, dto: StoreInvoiceDto) {
    const issues = new Issues();
    const tax = dto.invoice_type === 'tax';
    const requiredIf = (path: string, label: string) =>
      issues.add(
        path,
        'required_if',
        `The ${label} field is required when invoice type is tax.`,
        { other: 'invoice type', value: 'tax' },
      );
    if (tax && isEmpty(dto.client_tax_number)) {
      requiredIf('client_tax_number', 'client tax number');
    } else if (
      !isEmpty(dto.client_tax_number) &&
      !TAX_NUMBER.test(String(dto.client_tax_number))
    ) {
      issues.custom('client_tax_number', TAX_NUMBER_TEXT);
    }
    if (tax && isEmpty(dto.client_name))
      requiredIf('client_name', 'client name');
    if (tax && isEmpty(dto.client_phone)) {
      requiredIf('client_phone', 'client phone');
    }
    if (!isEmpty(dto.discount_type) && isEmpty(dto.discount)) {
      issues.add(
        'discount',
        'required_with',
        'The discount field is required when discount type is present.',
        { values: 'discount type' },
      );
    }
    this.discountType(issues, dto.discount, dto.discount_type);
    if (dto.has_vat !== false) {
      for (const [index, item] of (dto.items ?? []).entries()) {
        if (isEmpty(item.tax_id)) {
          issues.add(
            `items.${index}.tax_id`,
            'required',
            `The items.${index}.tax_id field is required.`,
          );
        }
      }
    }
    await this.stock(issues, dto);
    const lines = await this.paymentLines(issues, dto.payment_method);
    const tenant = await this.tenant(issues, userId, dto.to);
    issues.throwIfAny();
    return { lines, tenant };
  }

  async credit(userId: string, dto: CreditInvoiceDto) {
    const issues = new Issues();
    if (!isEmpty(dto.discount_type) && isEmpty(dto.discount_percent)) {
      issues.add(
        'discount_percent',
        'required_with',
        'The discount percent field is required when discount type is present.',
        { values: 'discount type' },
      );
    }
    this.discountType(issues, dto.discount, dto.discount_type);
    const original = await this.originalInvoice(issues, userId, dto);
    const lines = await this.paymentLines(issues, dto.payment_method);
    const tenant = await this.tenant(issues, userId, dto.to);
    issues.throwIfAny();
    return { lines, tenant, original };
  }

  /** `discount_type`: needed with a discount, and one of the two types. */
  private discountType(
    issues: Issues,
    discount: Scalar,
    type: string | null | undefined,
  ) {
    if (isEmpty(type)) {
      if (!isEmpty(discount)) {
        issues.add(
          'discount_type',
          'required_with',
          'The discount type field is required when discount is present.',
          { values: 'discount' },
        );
      }
    } else if (type !== 'percent' && type !== 'fixed') {
      issues.add(
        'discount_type',
        'in',
        'The selected discount type is invalid.',
      );
    }
  }

  /** A line of a product that is out of stock cannot be sold. */
  private async stock(issues: Issues, dto: StoreInvoiceDto) {
    for (const [index, item] of (dto.items ?? []).entries()) {
      if (!item.product_id || !isUuid(item.product_id)) continue;
      const product = await this.prisma.product.findUnique({
        where: { id: item.product_id },
        select: { count: true },
      });
      if (product && product.count <= 0) {
        issues.custom(`items.${index}.product_id`, NO_STOCK);
      }
    }
  }

  private async paymentLines(
    issues: Issues,
    lines: PaymentLineDto[] | undefined,
  ): Promise<CheckedPaymentLine[]> {
    const checked: CheckedPaymentLine[] = [];
    for (const [index, line] of (lines ?? []).entries()) {
      const base = `payment_method.${index}`;
      const method = isUuid(line.id)
        ? await this.prisma.paymentMethod.findUnique({ where: { id: line.id } })
        : null;
      if (!method) {
        issues.add(`${base}.id`, 'exists', 'The selected id is invalid.');
        continue;
      }
      const missing = (field: 'bank_id' | 'amount') =>
        issues.custom(
          `${base}.${field}`,
          `The ${base}.${field} field is required when payment method is ${method.name ?? ''}.`,
        );
      if (method.name === 'Bank' && isEmpty(line.bank_id)) missing('bank_id');
      if (method.name === 'Cash' && isEmpty(line.amount)) missing('amount');
      if (method.name === 'Network') {
        if (isEmpty(line.bank_id)) missing('bank_id');
        if (isEmpty(line.amount)) missing('amount');
      }
      checked.push({
        id: line.id,
        amount: line.amount,
        bank_id: line.bank_id,
        name: method.name,
      });
    }
    return checked;
  }

  /** The customer must exist and be one of the business' own. */
  private async tenant(issues: Issues, userId: string, id: string) {
    const tenant = isUuid(id)
      ? await this.prisma.businessTenant.findUnique({ where: { id } })
      : null;
    if (!tenant) {
      issues.add('to', 'exists', 'The selected to is invalid.');
    } else if (tenant.userId !== userId || tenant.deletedAt) {
      issues.custom('to', NOT_OWNED);
    }
    return tenant;
  }

  /** The invoice a credit note returns must be one of the business' own sales invoices. */
  private async originalInvoice(
    issues: Issues,
    userId: string,
    dto: CreditInvoiceDto,
  ) {
    const invoice = isUuid(dto.electronic_invoice_id)
      ? await this.prisma.electronicInvoice.findFirst({
          where: { id: dto.electronic_invoice_id, from: userId },
        })
      : null;
    if (!invoice) {
      issues.add(
        'electronic_invoice_id',
        'exists',
        'The selected electronic invoice id is invalid.',
      );
    }
    return invoice;
  }
}
