import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import type { User } from '../../generated/prisma/client';
import type { UploadedFile as Upload } from '../../infra/storage/storage.types';
import { SalarySettingsDto, SettingsHrDto } from './settings.dto';
import {
  SETTINGS_FILE_MAX_KB,
  SETTINGS_FILES_PER_UPLOAD,
  SettingsService,
} from './settings.service';

@Controller('business/humanResourcesSection')
@BusinessAuth()
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  /** New: the latest HR settings and the settings files (web settings page). */
  @Get('settings')
  @ResponseMessage('Data displayed successfully')
  showHr(@CurrentUser() user: User) {
    return this.service.showHr(user.id);
  }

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

  /** New: adds files (multipart `files`) to the HR settings files. */
  @Post('settings/files')
  @ResponseMessage('Data created successfully')
  @UseInterceptors(
    FilesInterceptor('files', SETTINGS_FILES_PER_UPLOAD + 1, {
      // A little over the rule, so a too-big file gets the validation message.
      limits: { fileSize: SETTINGS_FILE_MAX_KB * 1024 + 1024 },
    }),
  )
  addFiles(@CurrentUser() user: User, @UploadedFiles() files?: Upload[]) {
    return this.service.addFiles(user.id, files);
  }

  /** New: deletes one of the user's HR settings files. */
  @Delete('settings/files/:id')
  @ResponseMessage('Data deleted successfully')
  removeFile(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.removeFile(user.id, id);
  }

  @Post('salarySettings')
  @ResponseMessage('Data created successfully')
  storeSalary(@CurrentUser() user: User, @Body() dto: SalarySettingsDto) {
    return this.service.storeSalary(user.id, dto);
  }
}
