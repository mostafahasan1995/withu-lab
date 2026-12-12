import { Type } from 'class-transformer';
import {
  Allow,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  IsDateValue,
  IsExistingId,
  IsLaravelBoolean,
  IsNumeric,
  Nullable,
  NumericMin,
  Sometimes,
} from '../../accounting/common/validators';
import { Trimmed } from '../../common/validation/trimmed.decorator';

/** Value of a request field as PHP `empty()` sees it. */
export type Scalar = string | number | null | undefined;

export class PaymentLineDto {
  @IsNotEmpty()
  @IsExistingId()
  id: string;

  @Allow()
  amount?: Scalar;

  @Allow()
  bank_id?: Scalar;
}

/** One line of an invoice (old `items.*`). Values are only required, as in the old rules. */
class BaseItemDto {
  @IsNotEmpty()
  price: string | number;

  @IsNotEmpty()
  quantity: string | number;

  @IsNotEmpty()
  unit: string;

  @IsNotEmpty()
  item_name: string;

  @IsNotEmpty()
  category_name: string;
}

/** Credit note lines (and sales lines of a VAT invoice) need their tax. */
class ItemDto extends BaseItemDto {
  @IsNotEmpty()
  tax_id: string;
}

/**
 * A sales invoice line. `tax_id` is required unless the invoice says `has_vat: false`
 * (checked in `InvoiceRequestChecks`, which can see the whole body).
 */
export class InvoiceItemDto extends BaseItemDto {
  @Allow()
  tax_id?: string | null;

  @Allow()
  product_id?: string | null;
}

export class StoreInvoiceDto {
  @Trimmed()
  @IsNotEmpty()
  @IsIn(['simplified', 'tax'])
  invoice_type: 'simplified' | 'tax';

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoiceItemDto)
  items?: InvoiceItemDto[];

  @IsNotEmpty()
  @IsExistingId()
  to: string;

  @Allow()
  is_draft?: unknown;

  @Sometimes()
  @IsNumeric()
  partial_payment?: string | number;

  @Allow()
  client_tax_number?: string | null;

  @Allow()
  client_name?: string | null;

  @Allow()
  client_phone?: string | null;

  @Allow()
  discount?: Scalar;

  @Allow()
  discount_type?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PaymentLineDto)
  payment_method?: PaymentLineDto[];

  /** Invoice (issue) date, `YYYY-MM-DD`; today when not sent. */
  @Nullable()
  @IsDateValue()
  date?: string | null;

  /** Supply date, `YYYY-MM-DD`; today when not sent. */
  @Nullable()
  @IsDateValue()
  supply_date?: string | null;

  /** `false`: no VAT on any line (0%, lines need no tax). Default true. */
  @Sometimes()
  @IsLaravelBoolean()
  has_vat?: boolean;

  @Nullable()
  @IsString()
  @MaxLength(255)
  client_email?: string | null;

  /** Insurance (deposit) amount, kept on the invoice; not part of the VAT totals. */
  @Nullable()
  @IsNumeric()
  @NumericMin(0)
  insurance?: string | number | null;

  /** Coupon code the customer gave, kept on the invoice as text. */
  @Nullable()
  @IsString()
  @MaxLength(100)
  coupon_code?: string | null;
}

export class PayInvoiceDto {
  @IsNotEmpty()
  @IsExistingId()
  account_tree_id: string;

  @IsNotEmpty()
  @IsDateValue()
  date: string;

  @Sometimes()
  @IsNumeric()
  @NumericMin(0.01)
  amount?: string | number;

  @Allow()
  description?: string;
}

/** Credit note lines need the product. */
export class CreditItemDto extends ItemDto {
  @IsNotEmpty()
  product_id: string;
}

export class CreditInvoiceDto {
  @IsNotEmpty()
  @IsExistingId()
  electronic_invoice_id: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreditItemDto)
  items?: CreditItemDto[];

  @IsNotEmpty()
  @IsExistingId()
  to: string;

  @Allow()
  discount?: Scalar;

  @Allow()
  discount_percent?: Scalar;

  @Allow()
  discount_type?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PaymentLineDto)
  payment_method?: PaymentLineDto[];
}
