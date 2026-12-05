import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import { PayrollService } from '../payroll/payroll.service';
import { AdvanceDto, AttendanceDto, EndOfServiceDto } from './records.dto';
import { RecordsService } from './records.service';

const LISTED = 'Data displayed successfully';
const CREATED = 'Data created successfully';
const DONE = 'The operation was successful.';

/** Advances (add, list, edit, delete), attendance, end of service and payroll. */
@Controller('business/humanResourcesSection')
@BusinessAuth()
export class RecordsController {
  constructor(
    private readonly records: RecordsService,
    private readonly payroll: PayrollService,
  ) {}

  @Post('advance')
  @ResponseMessage(CREATED)
  createAdvance(@CurrentUser() user: User, @Body() dto: AdvanceDto) {
    return this.records.createAdvance(user.id, dto);
  }

  @Get('advance')
  @ResponseMessage(LISTED)
  listAdvances(
    @CurrentUser() user: User,
    @Page() page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.records.listAdvances(user.id, page, search || undefined);
  }

  @Put('advance/:id')
  @ResponseMessage(DONE)
  updateAdvance(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: AdvanceDto,
  ) {
    return this.records.updateAdvance(user.id, id, dto);
  }

  @Delete('advance/:id')
  @ResponseMessage(DONE)
  removeAdvance(@CurrentUser() user: User, @Param('id') id: string) {
    return this.records.removeAdvance(user.id, id);
  }

  @Get('payroll')
  @ResponseMessage(LISTED)
  getPayroll(
    @CurrentUser() user: User,
    @Query('year') year?: string,
    @Query('month') month?: string,
  ) {
    return this.payroll.payroll(user.id, year, month);
  }

  @Post('employeeAttendance')
  @ResponseMessage(CREATED)
  createAttendance(@CurrentUser() user: User, @Body() dto: AttendanceDto) {
    return this.records.createAttendance(user.id, dto);
  }

  @Get('employeeAttendance')
  @ResponseMessage(LISTED)
  listAttendances(
    @CurrentUser() user: User,
    @Page() page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.records.listAttendances(user.id, page, search || undefined);
  }

  @Post('endOfService')
  @ResponseMessage(CREATED)
  createEndOfService(@CurrentUser() user: User, @Body() dto: EndOfServiceDto) {
    return this.records.createEndOfService(user.id, dto);
  }

  @Get('endOfService')
  @ResponseMessage(LISTED)
  listEndOfService(
    @CurrentUser() user: User,
    @Page() page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.records.listEndOfService(user.id, page, search || undefined);
  }
}
