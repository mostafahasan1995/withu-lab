import {
  Body,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import type { User } from '../../generated/prisma/client';
import type { UploadedFile as Upload } from '../../infra/storage/storage.types';
import { SalarySettingsDto, SettingsHrDto } from './settings.dto';
import { SettingsService } from './settings.service';

@Controller('business/humanResourcesSection')
@BusinessAuth()
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  @Post('settings')
  @ResponseMessage('Data created successfully')
  @UseInterceptors(FileInterceptor('image'))
  storeHr(
    @CurrentUser() user: User,
    @Body() dto: SettingsHrDto,
    @UploadedFile() image?: Upload,
  ) {
    return this.service.storeHr(user.id, dto, image);
  }

  @Post('salarySettings')
  @ResponseMessage('Data created successfully')
  storeSalary(@CurrentUser() user: User, @Body() dto: SalarySettingsDto) {
    return this.service.storeSalary(user.id, dto);
  }
}
