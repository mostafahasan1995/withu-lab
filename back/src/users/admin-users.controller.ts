import { userListFilters } from './user-list-filters';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import {
  FileFieldsInterceptor,
  FileInterceptor,
} from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AdminAuth } from '../auth/guards/auth.decorators';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { Page } from '../common/pagination/page-request.decorator';
import type { PageRequest } from '../common/pagination/paginate';
import { BusinessUsersService } from './business-users.service';
import { UpdateBusinessProfileDto } from './dto/update-business-profile.dto';
import { UpdateOrdinaryProfileDto } from './dto/update-ordinary-profile.dto';
import { OrdinaryUsersService } from './ordinary-users.service';
import { MAX_IMAGE_BYTES } from './profile-files';
import { profileOrNotFound } from './profile-response';
import { firstFiles } from './profile-files';

const BUSINESS_FILES = ['image', 'logo', 'seal'].map((name) => ({
  name,
  maxCount: 1,
}));
const ordinaryImage = () =>
  FileInterceptor('image', { limits: { fileSize: MAX_IMAGE_BYTES } });

/** Admin management of business and ordinary users. */
@ApiTags('Admin users')
@Controller('admin')
@AdminAuth()
export class AdminUsersController {
  constructor(
    private readonly business: BusinessUsersService,
    private readonly ordinaries: OrdinaryUsersService,
  ) {}

  @Get('Business/getDeletedAccounts')
  @ResponseMessage('ok')
  businessDeleted(@Page() page: PageRequest) {
    return this.business.listDeleted(page);
  }

  // A state change on GET, as in the old API.
  @Get('Business/restore/:id')
  @ResponseMessage('ok')
  restoreBusiness(@Param('id') id: string) {
    return this.business.restore(id);
  }

  @Get('Business/all')
  @ResponseMessage('ok')
  allBusiness(
    @Page() page: PageRequest,
    @Query() query: Record<string, unknown>,
  ) {
    return this.business.listAll(page, userListFilters(query));
  }

  @Delete('Business/stopAccount/:id')
  @ResponseMessage('auth.stop_account')
  stopBusiness(@Param('id') id: string) {
    return this.business.deactivate(id);
  }

  @Get('Ordinaries/getDeletedAccounts')
  @ResponseMessage('ok')
  ordinariesDeleted(@Page() page: PageRequest) {
    return this.ordinaries.listDeleted(page);
  }

  @Get('Ordinaries/restore/:id')
  @ResponseMessage('ok')
  restoreOrdinary(@Param('id') id: string) {
    return this.ordinaries.restore(id);
  }

  @Get('Ordinaries/all')
  @ResponseMessage('ok')
  allOrdinaries(
    @Page() page: PageRequest,
    @Query() query: Record<string, unknown>,
  ) {
    return this.ordinaries.listAll(page, userListFilters(query));
  }

  @Delete('Ordinaries/stopAccount/:id')
  @ResponseMessage('stop account')
  stopOrdinary(@Param('id') id: string) {
    return this.ordinaries.deactivate(id);
  }

  @Get(['business/profile', 'business/profile/:id'])
  @ResponseMessage('common.ok')
  async businessProfile(
    @Param('id') id: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return profileOrNotFound(await this.business.profile(id, !!id), res);
  }

  @Post('business/updateProfile/:id')
  @HttpCode(200)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileFieldsInterceptor(BUSINESS_FILES, {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  @ResponseMessage('auth.profile_updated')
  updateBusiness(
    @Param('id') id: string,
    @Body() dto: UpdateBusinessProfileDto,
    @UploadedFiles() files: Record<string, Express.Multer.File[]> = {},
  ) {
    return this.business.updateProfile(id, dto, firstFiles(files), true);
  }

  @Get(['userOrdinary/profile', 'userOrdinary/profile/:id'])
  @ResponseMessage('Data displayed successfully')
  ordinaryProfile(@Param('id') id?: string) {
    return this.ordinaries.show(id, false);
  }

  // The same handler is registered under two paths in the old API.
  @Post(['updateProfileUserOrdinary/:id', 'userOrdinary/updateProfile/:id'])
  @HttpCode(200)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(ordinaryImage())
  @ResponseMessage('Update data successfully')
  updateOrdinary(
    @Param('id') id: string,
    @Body() dto: UpdateOrdinaryProfileDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.ordinaries.updateProfile(id, dto, image);
  }
}
