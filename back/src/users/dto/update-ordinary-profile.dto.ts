import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
} from 'class-validator';
import { Sometimes } from '../../common/validation/sometimes.decorator';
import { Trimmed } from '../../common/validation/trimmed.decorator';

const toBoolean = ({ value }: { value: unknown }) =>
  value === 1 || value === '1'
    ? true
    : value === 0 || value === '0'
      ? false
      : value;

/**
 * Old `UpdateProfileRequest`. `phone` and `password` are not accepted: the old code
 * saved them unchecked (a plain-text password, a phone without OTP); they change
 * through `updatePhoneNumber` and `updatePassword`. `image` is a multipart file.
 */
export class UpdateOrdinaryProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  username?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  company_name?: string;

  @ApiPropertyOptional({ enum: ['identity', 'residence'] })
  @IsOptional()
  @IsIn(['identity', 'residence'])
  identity_type?: 'identity' | 'residence';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nationality?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  full_address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: '1990-01-31' })
  @IsOptional()
  @IsDateString()
  date_of_birth?: string;

  @ApiPropertyOptional({ enum: ['individual', 'company'] })
  @Sometimes()
  @IsIn(['individual', 'company'])
  type?: 'individual' | 'company';

  @ApiPropertyOptional()
  @IsOptional()
  @Trimmed()
  @IsString()
  identity_residence?: string;

  @ApiPropertyOptional()
  @Sometimes()
  @Trimmed()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trimmed()
  @IsString()
  tax_number?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  national_address_country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  national_address_neighborhood?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  national_address_street?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  national_address_postal_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  national_address_sub_number?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  national_address_building_num?: string;

  /** Deactivates the account. */
  @ApiPropertyOptional()
  @Sometimes()
  @Transform(toBoolean)
  @IsBoolean()
  status_by_admin?: boolean;
}
