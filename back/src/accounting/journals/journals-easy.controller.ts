import {
  applyDecorators,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { I18nContext } from 'nestjs-i18n';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { UploadedFile as UploadedFileData } from '../../common/storage/file-storage';
import type { User } from '../../generated/prisma/client';
import { ListQuery } from '../common/list-query';
import { MULTER_LIMITS } from '../common/uploads';
import { JournalsEasyDto } from './dto/journals-easy.dto';
import { JournalsEasyService } from './journals-easy.service';

const EasyUpload = () =>
  applyDecorators(
    ApiConsumes('multipart/form-data', 'application/json'),
    UseInterceptors(FileInterceptor('file', MULTER_LIMITS)),
  );

const lang = () => I18nContext.current()?.lang ?? 'ar';

/**
 * Easy journals (from account to account). The old `show` and `destroy` methods do not
 * exist (500), so those two routes are not ported.
 */
@ApiTags('Accounting / Easy journals')
@Controller('business/ERP/Accounting/COA')
@BusinessAuth()
export class JournalsEasyController {
  constructor(private readonly easy: JournalsEasyService) {}

  @Get('JournalsEasy')
  @ResponseMessage('ok')
  index(
    @CurrentUser() user: User,
    @Query() query: ListQuery,
    @Page() page: PageRequest,
  ) {
    return this.easy.index(user.id, query, page, lang());
  }

  @Post('JournalsEasy')
  @HttpCode(201)
  @EasyUpload()
  @ResponseMessage('Data created successfully')
  create(
    @CurrentUser() user: User,
    @Body() dto: JournalsEasyDto,
    @UploadedFile() file?: UploadedFileData,
  ) {
    return this.easy.create(user.id, dto, file);
  }

  @Put('JournalsEasy/:id')
  @HttpCode(200)
  @EasyUpload()
  @ResponseMessage('common.ok')
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: JournalsEasyDto,
    @UploadedFile() file?: UploadedFileData,
  ) {
    return this.easy.update(user.id, id, dto, file);
  }

  @Patch('JournalsEasy/:id')
  @HttpCode(200)
  @EasyUpload()
  @ResponseMessage('common.ok')
  patch(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: JournalsEasyDto,
    @UploadedFile() file?: UploadedFileData,
  ) {
    return this.update(user, id, dto, file);
  }

  @Get('JournalEasyTypes')
  @ResponseMessage('ok')
  types() {
    return this.easy.types();
  }

  @Get('JournalEasyTypes/:type')
  @ResponseMessage('ok')
  accountsByType(@CurrentUser() user: User, @Param('type') type: string) {
    return this.easy.accountsByType(user.id, type, lang());
  }
}
