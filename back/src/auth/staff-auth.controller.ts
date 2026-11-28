import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { UseValidationStyle } from '../common/validation/validation-style.decorator';
import {
  AdminLoginDto,
  EmployeeLoginDto,
  LoginAsDto,
} from './dto/staff-login.dto';
import { AdminAuth } from './guards/auth.decorators';
import { StaffAuthService } from './staff-auth.service';

@ApiTags('Admin auth')
@Controller('admin')
export class AdminAuthController {
  constructor(private readonly staff: StaffAuthService) {}

  @Post('login')
  @HttpCode(200)
  @ResponseMessage('auth.operation_done')
  login(@Body() dto: AdminLoginDto) {
    return this.staff.adminLogin(dto.email, dto.password);
  }

  // The old route sits outside the admin group but checks the admin token itself.
  @Post('login-as')
  @HttpCode(200)
  @AdminAuth('auth.unauthorized_user')
  @UseValidationStyle('laravel')
  @ResponseMessage('auth.operation_done')
  loginAs(@Body() dto: LoginAsDto) {
    return this.staff.loginAsBusiness(dto.userId);
  }
}

@ApiTags('Employee auth')
@Controller('employees')
export class EmployeeAuthController {
  constructor(private readonly staff: StaffAuthService) {}

  /** New route (the old API had no employee login). */
  @Post('login')
  @HttpCode(200)
  @ResponseMessage('auth.operation_done')
  login(@Body() dto: EmployeeLoginDto) {
    return this.staff.employeeLogin(dto.employee_name, dto.password);
  }
}
