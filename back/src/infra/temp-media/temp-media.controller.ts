import {
  Body,
  Controller,
  HttpCode,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import {
  FileFieldsInterceptor,
  NoFilesInterceptor,
} from '@nestjs/platform-express';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import type { User } from '../../generated/prisma/client';
import type { UploadedFile } from '../storage/storage.types';
import { Authenticated } from '../http/authenticated.decorator';
import { problem } from '../http/problems';
import { TempMediaService } from './temp-media.service';

type Upload = UploadedFile;

const MAX_FILE_BYTES = 50 * 1024 * 1024;

@Controller('business')
@Authenticated('business')
export class TempMediaController {
  constructor(private readonly service: TempMediaService) {}

  @Post('saveTempMedia')
  @HttpCode(200)
  @ResponseMessage('ok')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'image', maxCount: 1 },
        { name: 'video', maxCount: 1 },
      ],
      { limits: { fileSize: MAX_FILE_BYTES } },
    ),
  )
  save(
    @CurrentUser() user: User,
    @UploadedFiles() files?: { image?: Upload[]; video?: Upload[] },
  ): Promise<string> {
    return this.service.save(user.id, files?.image?.[0], files?.video?.[0]);
  }

  @Post('deleteTempMedia')
  @HttpCode(200)
  @ResponseMessage('Data deleted successfully')
  @UseInterceptors(NoFilesInterceptor())
  async remove(
    @CurrentUser() user: User,
    @Body() body: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> {
    const paths = body.deleted_images;
    if (!Array.isArray(paths) || paths.some((p) => typeof p !== 'string')) {
      throw problem();
    }
    // Only the caller's own temp uploads (400 "does not belong" otherwise, nothing deleted).
    await this.service.remove(paths as string[], user.id);
    return body;
  }
}
