import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import type { UploadedFile as Upload } from '../../infra/storage/storage.types';
import { EmployeeDto } from './employee.dto';
import { EmployeesService } from './employees.service';

const PHOTO = FileInterceptor('residence_permit_photo');

@Controller('business/humanResourcesSection/employee')
@BusinessAuth()
export class EmployeesController {
  constructor(private readonly service: EmployeesService) {}

  @Get('index')
  @ResponseMessage('Data displayed successfully')
  index(
    @CurrentUser() user: User,
    @Page() page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.service.list(user.id, page, search || undefined);
  }

  @Get('show/:id')
  @ResponseMessage('Data displayed successfully')
  show(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.show(user.id, id);
  }

  @Post('add')
  @ResponseMessage('Data created successfully')
  @UseInterceptors(PHOTO)
  add(
    @CurrentUser() user: User,
    @Body() dto: EmployeeDto,
    @UploadedFile() photo?: Upload,
  ) {
    return this.service.add(user.id, dto, photo);
  }

  @Post('update/:id')
  @HttpCode(200)
  @ResponseMessage('Update data successfully')
  @UseInterceptors(PHOTO)
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: EmployeeDto,
    @UploadedFile() photo?: Upload,
  ) {
    return this.service.update(user.id, id, dto, photo);
  }

  @Delete('delete/:id/:status')
  @ResponseMessage('Data deleted successfully')
  remove(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Param('status') status: string,
  ) {
    return this.service.remove(user.id, id, status);
  }
}
