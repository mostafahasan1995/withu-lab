import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Trimmed } from '../../common/validation/trimmed.decorator';

/** Old `Admin\LoginRequest`. */
export class AdminLoginDto {
  @ApiProperty()
  @Trimmed()
  @IsNotEmpty()
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: 8, maxLength: 32 })
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(32)
  password: string;
}

/** Old inline validation of `admin/login-as` (`required|exists:users,id`). */
export class LoginAsDto {
  @ApiProperty({ format: 'uuid' })
  @Trimmed()
  @IsNotEmpty()
  userId: string;
}

/** New route `employees/login`. */
export class EmployeeLoginDto {
  @ApiProperty()
  @Trimmed()
  @IsNotEmpty()
  @IsString()
  employee_name: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  password: string;
}
