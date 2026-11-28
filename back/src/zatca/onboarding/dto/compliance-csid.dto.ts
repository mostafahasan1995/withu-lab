import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Trimmed } from '../../../common/validation/trimmed.decorator';

/** Body of the compliance CSID request. Only the one-time password is required. */
export class ComplianceCsidDto {
  /** One-time password from the Fatoora portal, six digits. */
  @Trimmed()
  @IsNotEmpty()
  @Matches(/^\d{6}$/)
  otp: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  common_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  organization_unit_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  egs_serial_number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  business_category?: string;

  /** Tax, simplified, reserved, reserved: `1000`, `0100` or `1100`. */
  @IsOptional()
  @IsIn(['1000', '0100', '1100'])
  invoice_types?: string;
}
