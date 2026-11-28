import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { AdminAuth, BusinessAuth } from '../../auth/guards/auth.decorators';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import {
  AddEmployeeTypeDto,
  EmployeeTypesService,
  UpdateEmployeeTypeDto,
} from './employee-types.service';

@Controller('business/humanResourcesSection/employeeType')
@BusinessAuth()
export class BusinessEmployeeTypesController {
  constructor(private readonly service: EmployeeTypesService) {}

  @Get('index')
  @ResponseMessage('Data displayed successfully')
  index(@Page() page: PageRequest, @Query('search') search?: string) {
    return this.service.list(page, search || undefined);
  }
}

@Controller('admin/humanResourcesSection/employeeType')
@AdminAuth()
export class AdminEmployeeTypesController {
  constructor(private readonly service: EmployeeTypesService) {}

  @Get('index')
  @ResponseMessage('Data displayed successfully')
  index(@Page() page: PageRequest, @Query('search') search?: string) {
    return this.service.list(page, search || undefined);
  }

  @Post('add')
  @ResponseMessage('Data created successfully')
  add(@Body() dto: AddEmployeeTypeDto) {
    return this.service.add(dto);
  }

  @Post('update/:id')
  @HttpCode(200)
  @ResponseMessage('Update data successfully')
  update(@Param('id') id: string, @Body() dto: UpdateEmployeeTypeDto) {
    return this.service.update(id, dto);
  }

  @Delete('delete/:id/:status')
  @ResponseMessage('Data deleted successfully')
  remove(@Param('id') id: string, @Param('status') status: string) {
    return this.service.remove(id, status);
  }
}
