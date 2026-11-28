import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Trimmed } from '../../common/validation/trimmed.decorator';

export class LoginEmailDto {
  @ApiProperty()
  @Trimmed()
  @IsNotEmpty()
  @IsEmail()
  email: string;
}

export class CheckCodeEmailDto {
  @ApiProperty({ example: '1234' })
  @Trimmed()
  @IsNotEmpty()
  code: string;

  /** Not in the old API. When sent, the attempt limit applies to that account. */
  @ApiPropertyOptional()
  @Trimmed()
  @IsOptional()
  @IsEmail()
  email?: string;
}

export class SavePasswordDto {
  @ApiProperty()
  @Trimmed()
  @IsNotEmpty()
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: 6 })
  @IsNotEmpty()
  @IsString()
  @MinLength(6)
  password: string;
}

export class LoginOldEmailDto {
  @ApiProperty()
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  @IsEmail()
  @MaxLength(100)
  email: string;

  @ApiProperty({ minLength: 6 })
  @IsNotEmpty()
  @IsString()
  @MinLength(6)
  password: string;
}
