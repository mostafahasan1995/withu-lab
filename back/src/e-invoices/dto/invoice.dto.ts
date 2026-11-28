import { Type } from 'class-transformer';
import {
  Allow,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import {
  IsDateValue,
  IsExistingId,
  IsNumeric,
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
class ItemDto {
  @IsNotEmpty()
  price: string | number;

  @IsNotEmpty()
  quantity: string | number;

  @IsNotEmpty()
  unit: string;

  @IsNotEmpty()
  item_name: string;

  @IsNotEmpty()
  tax_id: string;

  @IsNotEmpty()
  category_name: string;
}

export class InvoiceItemDto extends ItemDto {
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
