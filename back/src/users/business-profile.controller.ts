import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Res,
  UnauthorizedException,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { BusinessAuth } from '../auth/guards/auth.decorators';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { Page } from '../common/pagination/page-request.decorator';
import type { PageRequest } from '../common/pagination/paginate';
import type { User } from '../generated/prisma/client';
import { BusinessUsersService } from './business-users.service';
import { channelOf } from '../auth/dto/phone-login.dto';
import { ChangePhoneDto, UpdatePhoneDto } from './dto/account-security.dto';
import { UpdateBusinessProfileDto } from './dto/update-business-profile.dto';
import { PhoneChangeService } from './phone-change.service';
import { profileOrNotFound } from './profile-response';
import { firstFiles } from './profile-files';

const FILE_FIELDS = ['image', 'logo', 'seal'].map((name) => ({
  name,
  maxCount: 1,
}));

/** Public profile of a business user: no phone, and its private fields are null. */
@ApiTags('Business profile')
@Controller('profile')
export class PublicBusinessProfileController {
  constructor(private readonly users: BusinessUsersService) {}

  // The old route also served "the current user" without an id, but has no auth: that was a 500.
  @Get([':id', ''])
  @ResponseMessage('common.ok')
  async show(
    @Param('id') id: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!id) {
      throw new UnauthorizedException('auth.unauthenticated');
    }
    return profileOrNotFound(await this.users.profile(id, true, true), res);
  }
}

@ApiTags('Business profile')
@Controller('business')
@BusinessAuth()
export class BusinessProfileController {
  constructor(
    private readonly users: BusinessUsersService,
    private readonly phoneChange: PhoneChangeService,
  ) {}

  @Post('updateProfileBusiness')
  @HttpCode(200)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileFieldsInterceptor(FILE_FIELDS, {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  @ResponseMessage('auth.profile_updated')
  updateProfile(
    @CurrentUser() user: User,
    @Body() dto: UpdateBusinessProfileDto,
    @UploadedFiles() files: Record<string, Express.Multer.File[]> = {},
  ) {
    return this.users.updateProfile(user.id, dto, firstFiles(files), false);
  }

  @Get(['profile', 'profile/:id'])
  @ResponseMessage('common.ok')
  async profile(
    @CurrentUser() user: User,
    @Param('id') id: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return profileOrNotFound(
      await this.users.profile(id ?? user.id, !!id),
      res,
    );
  }

  @Post('sendConfirmPhone')
  @HttpCode(200)
  @ResponseMessage('auth.phone_code_sent')
  sendConfirmPhone(@CurrentUser() user: User, @Body() dto: ChangePhoneDto) {
    return this.phoneChange.sendCode('business', user, {
      current_phone: dto.current_phone,
      new_phone: dto.new_phone,
      channel: channelOf(dto.type_message),
    });
  }

  @Post('updatePhone')
  @HttpCode(200)
  @ResponseMessage('auth.data_updated')
  updatePhone(@CurrentUser() user: User, @Body() dto: UpdatePhoneDto) {
    return this.phoneChange.confirm('business', user, dto.confirmation_code);
  }

  @Delete('stopAccount')
  @ResponseMessage('auth.stop_account')
  stopAccount(@CurrentUser() user: User) {
    return this.users.deactivate(user.id);
  }

  // A list registered as DELETE in the old API; kept so the apps keep working.
  @Delete('getDeletedAccounts')
  @ResponseMessage('ok')
  getDeletedAccounts(@Page() page: PageRequest) {
    return this.users.listDeleted(page);
  }
}
