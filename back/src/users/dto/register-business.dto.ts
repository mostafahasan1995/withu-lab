import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { CheckCodeDto } from '../../auth/dto/phone-login.dto';
import { Trimmed } from '../../common/validation/trimmed.decorator';

/** Present and not empty: an empty optional field is simply not saved. */
const Filled = () =>
  ValidateIf(
    (_object, value) => value !== undefined && value !== null && value !== '',
  );

/**
 * Provider sign-up from the web (`POST business/register`): the phone and the code that
 * `business/login` sent (as `business/checkCode`), plus the profile. Everything is required
 * except the commercial registration number.
 */
export class RegisterBusinessDto extends CheckCodeDto {
  /** Full name of the provider. */
  @ApiProperty({ example: 'Mostafa Hasan' })
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  username: string;

  /** Establishment name. */
  @ApiProperty({ example: 'Al Noor Stays' })
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  company_name: string;

  @ApiProperty({ example: 'owner@example.com' })
  @Trimmed()
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(255)
  email: string;

  /** A city of `public/cities`. */
  @ApiProperty({ format: 'uuid' })
  @Trimmed()
  @IsNotEmpty()
  @IsUUID()
  city_id: string;

  @ApiPropertyOptional({ example: '1010123456' })
  @Filled()
  @Trimmed()
  @IsString()
  @MaxLength(255)
  commercial_registration_no?: string;
}

/**
 * `POST business/register/profile`: the same profile for an account that is already logged in
 * (the web signs in with `business/checkCode` first and asks for the profile after): the
 * sign-up fields without the phone and the code, with the same rules.
 */
export class CompleteBusinessProfileDto extends OmitType(RegisterBusinessDto, [
  'phone',
  'code',
] as const) {}
