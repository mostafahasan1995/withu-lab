import { IsIn, IsNotEmpty, IsString } from 'class-validator';
import { Trimmed } from '../../../common/validation/trimmed.decorator';
import {
  IsDateValue,
  IsExistingId,
  IsNumeric,
  NumericMin,
  Nullable,
  Sometimes,
} from '../../common/validators';

/** Old `FinancialBondRequest` for POST. */
export class StoreBondDto {
  @Trimmed()
  @IsNotEmpty()
  @IsExistingId()
  account_tree_id: string;

  @Sometimes()
  @IsString()
  destination_id?: string;

  @Trimmed()
  @IsNotEmpty()
  @IsIn(['catch', 'exchange'])
  bond_type: 'catch' | 'exchange';

  @Sometimes()
  @IsString()
  destination_name?: string;

  @Nullable()
  @IsString()
  description?: string | null;

  @Nullable()
  @IsString()
  transfer_reference?: string | null;

  @Trimmed()
  @IsNotEmpty()
  @IsDateValue()
  date: string;

  @IsNotEmpty()
  @IsNumeric()
  @NumericMin(0.01)
  amount: string | number;
}

/** Old `FinancialBondRequest` for PUT. */
export class UpdateBondDto {
  @Nullable()
  @IsString()
  account_tree_id?: string | null;

  @Nullable()
  @IsString()
  description?: string | null;

  @Nullable()
  @IsString()
  transfer_reference?: string | null;

  @Nullable()
  @IsDateValue()
  date?: string | null;

  @Nullable()
  @IsNumeric()
  @NumericMin(0.01)
  amount?: string | number | null;
}
