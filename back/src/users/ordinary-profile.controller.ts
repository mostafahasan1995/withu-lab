import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { channelOf } from '../auth/dto/phone-login.dto';
import { OrdinaryAuth } from '../auth/guards/auth.decorators';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { ResponseMessage } from '../common/http/response-message.decorator';
import type { UserOrdinary } from '../generated/prisma/client';
import {
  ChangePhoneDto,
  UpdatePasswordDto,
  UpdatePhoneDto,
} from './dto/account-security.dto';
import { UpdateOrdinaryProfileDto } from './dto/update-ordinary-profile.dto';
import { OrdinaryUsersService } from './ordinary-users.service';
import { PhoneChangeService } from './phone-change.service';
import { MAX_IMAGE_BYTES } from './profile-files';

@ApiTags('Ordinary profile')
@Controller('ordinaries')
@OrdinaryAuth()
export class OrdinaryProfileController {
  constructor(
    private readonly users: OrdinaryUsersService,
    private readonly phoneChange: PhoneChangeService,
  ) {}

  @Post('updateProfileUserOrdinary')
  @HttpCode(200)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: MAX_IMAGE_BYTES } }),
  )
  @ResponseMessage('Update data successfully')
  updateProfile(
    @CurrentUser() user: UserOrdinary,
    @Body() dto: UpdateOrdinaryProfileDto,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    return this.users.updateProfile(user.id, dto, image);
  }

  @Get('showProfileUserOrdinary')
  @ResponseMessage('Data displayed successfully')
  show(@CurrentUser() user: UserOrdinary) {
    return this.users.show(user.id, true);
  }

  @Delete('stopAccount')
  @ResponseMessage('stop account')
  stopAccount(@CurrentUser() user: UserOrdinary) {
    return this.users.deactivate(user.id);
  }

  @Post('sendConfirmPhone')
  @HttpCode(200)
  @ResponseMessage('auth.phone_code_sent')
  sendConfirmPhone(
    @CurrentUser() user: UserOrdinary,
    @Body() dto: ChangePhoneDto,
  ) {
    return this.phoneChange.sendCode('ordinary', user, {
      current_phone: dto.current_phone,
      new_phone: dto.new_phone,
      channel: channelOf(dto.type_message),
    });
  }

  @Post('updatePhoneNumber')
  @HttpCode(200)
  @ResponseMessage('auth.data_updated')
  updatePhone(@CurrentUser() user: UserOrdinary, @Body() dto: UpdatePhoneDto) {
    return this.phoneChange.confirm('ordinary', user, dto.confirmation_code);
  }

  @Post('updatePassword')
  @HttpCode(200)
  @ResponseMessage('auth.data_updated')
  updatePassword(
    @CurrentUser() user: UserOrdinary,
    @Body() dto: UpdatePasswordDto,
  ) {
    return this.users.updatePassword(user, dto.old_password, dto.new_password);
  }
}
