import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Trimmed } from '../../../common/validation/trimmed.decorator';
import {
  IsDateValue,
  IsExistingId,
  IsNumeric,
  NumericMin,
  Nullable,
  Sometimes,
} from '../../common/validators';

/** One product line of a purchase or returned invoice (old `products.*`). */
export class InvoiceProductDto {
  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  product_id: string;

  @Nullable()
  @IsString()
  category_name?: string | null;

  @Nullable()
  @IsExistingId()
  account_tree_id?: string | null;

  @Type(() => Number)
  @IsNotEmpty()
  @Min(0)
  @IsInt()
  count: number;

  @IsNotEmpty()
  @IsNumeric()
  @NumericMin(0)
  price_unit: string | number;

  @Nullable()
  @IsNumeric()
  @NumericMin(0)
  discount_value?: string | number | null;

  @Nullable()
  @IsIn(['fixed', 'percent'])
  discount_type?: 'fixed' | 'percent' | null;

  @Nullable()
  @IsExistingId()
  tax_id?: string | null;

  /** VAT rate of the line in percent (the field name is the old one). */
  @Nullable()
  @IsNumeric()
  @NumericMin(0)
  VAT_percent?: string | number | null;
}

/** Old `AccountingInvoiceRequest` for POST. */
export class StoreInvoiceDto {
  @Trimmed()
  @IsNotEmpty()
  invoice_number: string;

  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  payment_term_id: string;

  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  supplier_id: string;

  @Nullable()
  @IsDateValue()
  release_date?: string | null;

  @Nullable()
  @IsDateValue()
  due_date?: string | null;

  @Nullable()
  @IsDateValue()
  supply_date?: string | null;

  @Nullable()
  @IsString()
  note?: string | null;

  @IsNotEmpty()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InvoiceProductDto)
  products: InvoiceProductDto[];
}

/** Old `AccountingInvoiceRequest` for PUT: the supplier stays required, the rest is optional. */
export class UpdateInvoiceDto {
  @Sometimes()
  @Trimmed()
  @IsNotEmpty()
  invoice_number?: string;

  @Sometimes()
  @Trimmed()
  @IsExistingId()
  payment_term_id?: string;

  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  supplier_id: string;

  @Nullable()
  @IsDateValue()
  release_date?: string | null;

  @Nullable()
  @IsDateValue()
  due_date?: string | null;

  @Nullable()
  @IsDateValue()
  supply_date?: string | null;

  @Nullable()
  @IsString()
  note?: string | null;

  @Nullable()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoiceProductDto)
  products?: InvoiceProductDto[] | null;
}

/** Old `ReturnedInvoicesRequest`: an invoice that returns goods of a purchase invoice. */
export class ReturnedInvoiceDto extends StoreInvoiceDto {
  /** `unique_id` (e.g. BIL000045) of the purchase invoice being returned. */
  @Trimmed()
  @IsNotEmpty()
  parent_invoice_id: string;

  /** Account that settles the returned invoice. */
  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  account_paid_id: string;
}

/** Old `CreditorNoticeRequest` and `BillPaymentsRequest` (same rules). */
export class PaymentNoticeDto {
  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  account_tree_id: string;

  @Sometimes()
  @IsExistingId()
  supplier_id?: string;

  @Sometimes()
  @IsExistingId()
  accounting_invoice_id?: string;

  @Nullable()
  @IsString()
  description?: string | null;

  @IsNotEmpty()
  @IsNumeric()
  amount_paid: string | number;

  @IsNotEmpty()
  @IsNumeric()
  remaining_balance: string | number;

  @Nullable()
  @IsDateValue()
  date?: string | null;

  @Nullable()
  @IsString()
  amount_word?: string | null;

  @Sometimes()
  @IsIn(['partially_paid', 'paid'])
  status?: 'partially_paid' | 'paid';
}
