import { ApiProperty } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Trimmed } from '../../common/validation/trimmed.decorator';

/** Old `ChangePhoneRequest`. */
export class ChangePhoneDto {
  @ApiProperty()
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(15)
  current_phone: string;

  @ApiProperty()
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(15)
  new_phone: string;

  @ApiProperty({ enum: ['sms', 'whatsapp'] })
  @Trimmed()
  @IsNotEmpty()
  @MaxLength(255)
  @Matches(/(sms|whatsapp)/)
  type_message: string;
}

/** Old `UpdatePhoneRequest`. */
export class UpdatePhoneDto {
  @ApiProperty()
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @MaxLength(6)
  confirmation_code: string;
}

/** Old `UpdatePasswordRequest`. */
export class UpdatePasswordDto {
  @ApiProperty()
  @IsNotEmpty()
  old_password: string;

  @ApiProperty({ minLength: 8 })
  @IsNotEmpty()
  @MinLength(8)
  new_password: string;
}
