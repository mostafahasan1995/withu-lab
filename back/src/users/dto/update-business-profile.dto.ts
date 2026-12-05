import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsString,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { Trimmed } from '../../common/validation/trimmed.decorator';

// Laravel's `boolean` also accepts 1, 0, "1" and "0" (multipart sends strings).
/** Present and not emptied: an empty value clears the field without the format check. */
const Filled = () =>
  ValidateIf((_object, value) => value !== undefined && value !== '');

const toBoolean = ({ value }: { value: unknown }) =>
  value === 1 || value === '1'
    ? true
    : value === 0 || value === '0'
      ? false
      : value;

/**
 * Old `updateProfileRequest` plus the other mass-assignable profile fields.
 * Fields keep the old rule order, which decides the order of validation messages.
 * `phone` is not accepted: it changes only through the OTP confirmation routes.
 * `image`, `logo` and `seal` are multipart files.
 */
export class UpdateBusinessProfileDto {
  @ApiPropertyOptional()
  @Sometimes()
  @Trimmed()
  @IsString()
  identity_residence?: string;

  @ApiPropertyOptional()
  @Sometimes()
  @Trimmed()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @Sometimes()
  @Trimmed()
  @IsString()
  tax_number?: string;

  @ApiPropertyOptional()
  @Sometimes()
  @IsString()
  commercial_registration_no?: string;

  /** Admin only: deactivates the account. */
  @ApiPropertyOptional()
  @Sometimes()
  @Transform(toBoolean)
  @IsBoolean()
  status_by_admin?: boolean;

  @ApiPropertyOptional()
  @Sometimes()
  @IsString()
  company_name?: string;

  @ApiPropertyOptional()
  @Sometimes()
  @IsString()
  username?: string;

  @ApiPropertyOptional({ enum: ['business', 'company'] })
  @Sometimes()
  @IsIn(['business', 'company'])
  type_account?: 'business' | 'company';

  @ApiPropertyOptional()
  @Sometimes()
  @IsString()
  about?: string;

  @ApiPropertyOptional({ enum: ['identity', 'residence'] })
  @Sometimes()
  @IsIn(['identity', 'residence'])
  identity_type?: 'identity' | 'residence';

  @ApiPropertyOptional()
  @Sometimes()
  @IsString()
  national_address_country?: string;

  @ApiPropertyOptional()
  @Sometimes()
  @IsString()
  national_address_neighborhood?: string;

  @ApiPropertyOptional()
  @Sometimes()
  @IsString()
  national_address_street?: string;

  /** Saudi postal code: exactly 5 digits (owner's rule, 2026-12-05); empty clears it. */
  @ApiPropertyOptional({ example: '12251' })
  @Filled()
  @Trimmed()
  @IsString()
  @Matches(/^\d{5}$/)
  national_address_postal_code?: string;

  /** Building number: exactly 4 digits (owner's rule, 2026-12-05); empty clears it. */
  @ApiPropertyOptional({ example: '1234' })
  @Filled()
  @Trimmed()
  @IsString()
  @Matches(/^\d{4}$/)
  national_address_building_num?: string;

  @ApiPropertyOptional()
  @Sometimes()
  @IsString()
  national_address_sub_number?: string;
}
