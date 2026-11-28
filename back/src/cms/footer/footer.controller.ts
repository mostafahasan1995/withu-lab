import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { AdminAuth } from '../../auth/guards/auth.decorators';
import { ProblemOnErrorInterceptor } from '../../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { FooterService } from './footer.service';
import { parseFooterRequest } from './footer-request';
import { attachFiles, type FieldFile } from './multipart';

@Controller()
@UseInterceptors(ProblemOnErrorInterceptor)
export class FooterController {
  constructor(private readonly service: FooterService) {}

  @Get('settings/footer/index')
  @ResponseMessage('Data displayed successfully')
  index() {
    return this.service.index();
  }

  @Get('admin/settings/footer/index')
  @AdminAuth()
  @ResponseMessage('Data displayed successfully')
  adminIndex() {
    return this.service.index();
  }

  /** One call creates, updates and deletes the footer, its social icons, groups and items. */
  @Post('admin/settings/footer/crud')
  @HttpCode(200)
  @AdminAuth()
  @ResponseMessage('ok')
  @UseInterceptors(
    AnyFilesInterceptor({ limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  crud(
    @Body() body: Record<string, unknown>,
    @UploadedFiles() files: FieldFile[] = [],
  ) {
    return this.service.crud(parseFooterRequest(attachFiles(body, files)));
  }
}
