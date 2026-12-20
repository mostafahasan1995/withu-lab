import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { Trimmed } from '../../common/validation/trimmed.decorator';

/** Which channel the code goes out on: `type_message` is `sms` or `whatsapp`. */
export const channelOf = (typeMessage: string): 'sms' | 'whatsapp' =>
  typeMessage.includes('whatsapp') ? 'whatsapp' : 'sms';

class SendCodeDto {
  @ApiProperty({ enum: ['sms', 'whatsapp'] })
  @Trimmed()
  @IsNotEmpty()
  @MaxLength(255)
  @Matches(/(sms|whatsapp)/)
  type_message: string;
}

/** Old `LessorRequest`. */
export class BusinessLoginDto extends SendCodeDto {
  @ApiProperty({ example: '0512345678' })
  @Trimmed()
  @IsNotEmpty()
  @Matches(/^([0-9\s\-+()]*)$/)
  @Length(10, 11)
  phone: string;
}

/**
 * Old `Authentication\LoginRequest`: a leading `+` is dropped. The service then takes a Saudi
 * mobile only and normalises it to `9665…` (400 `incorrect number` otherwise).
 */
export class OrdinaryLoginDto extends SendCodeDto {
  @ApiProperty({ example: '966512345678' })
  @Trimmed()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/^\++/, '') : value,
  )
  @IsNotEmpty()
  @IsString()
  phone: string;
}

/** Old `CodeRequest`. */
export class CheckCodeDto {
  @ApiProperty()
  @Trimmed()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ example: '1234' })
  @Trimmed()
  @IsNotEmpty()
  @Length(4, 4)
  code: string;
}
