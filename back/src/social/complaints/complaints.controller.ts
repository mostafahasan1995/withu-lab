import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import {
  AdminAuth,
  BusinessAuth,
  OrdinaryAuth,
} from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ProblemOnErrorInterceptor } from '../../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User, UserOrdinary } from '../../generated/prisma/client';
import { AddComplaintDto } from './complaint.dto';
import {
  ComplaintsService,
  type OwnerComplaintQuery,
} from './complaints.service';
import { ReasonsService } from './reasons.service';

@Controller()
@UseInterceptors(ProblemOnErrorInterceptor)
export class ComplaintsController {
  constructor(
    private readonly complaints: ComplaintsService,
    private readonly reasons: ReasonsService,
  ) {}

  @Get('business/complaint/FiltersAndSearch')
  @BusinessAuth()
  @ResponseMessage('Data displayed successfully')
  ownerList(
    @CurrentUser() owner: User,
    @Page() page: PageRequest,
    @Query() query: OwnerComplaintQuery,
  ) {
    return this.complaints.ownerList(owner.id, page, query);
  }

  @Post('ordinaries/complaint/add')
  @OrdinaryAuth()
  @ResponseMessage('Data created successfully')
  add(@CurrentUser() tenant: UserOrdinary, @Body() dto: AddComplaintDto) {
    return this.complaints.add(tenant.id, dto);
  }

  @Delete('admin/PropertySection/complaint/:id')
  @AdminAuth()
  @ResponseMessage('Data deleted successfully')
  remove(@Param('id') id: string) {
    return this.complaints.remove(id);
  }

  @Get('admin/ReasonComplaint/allComplaint')
  @AdminAuth()
  @ResponseMessage('Data displayed successfully')
  allComplaints(@Page() page: PageRequest) {
    return this.complaints.allForAdmin(page);
  }

  @Get('ordinaries/ReasonComplaint')
  @OrdinaryAuth()
  @ResponseMessage('Data displayed successfully')
  reasonsForTenant() {
    return this.reasons.list();
  }

  @Get('admin/ReasonComplaint')
  @AdminAuth()
  @ResponseMessage('Data displayed successfully')
  reasonsForAdmin() {
    return this.reasons.list();
  }

  @Post('admin/ReasonComplaint/add')
  @AdminAuth()
  @ResponseMessage('Data created successfully')
  addReason(@Body('name') name?: unknown) {
    return this.reasons.add(name);
  }

  @Post('admin/ReasonComplaint/update/:id')
  @HttpCode(200)
  @AdminAuth()
  @ResponseMessage('Update data successfully')
  updateReason(@Param('id') id: string, @Body('name') name?: unknown) {
    return this.reasons.update(id, name);
  }

  @Delete('admin/ReasonComplaint/:id')
  @AdminAuth()
  @ResponseMessage('Data deleted successfully')
  removeReason(@Param('id') id: string) {
    return this.reasons.remove(id);
  }
}
