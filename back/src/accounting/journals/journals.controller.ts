import {
  applyDecorators,
  Body,
  Controller,
  Delete,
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
import { searchText } from '../common/list-query';
import { MULTER_LIMITS } from '../common/uploads';
import {
  ShowJournalQuery,
  StoreJournalDto,
  UpdateJournalDto,
} from './dto/journal.dto';
import { DEFAULT_JOURNAL_PAGE_SIZE, JournalsService } from './journals.service';

const JournalUpload = () =>
  applyDecorators(
    HttpCode(200),
    ApiConsumes('multipart/form-data', 'application/json'),
    UseInterceptors(FileInterceptor('file', MULTER_LIMITS)),
  );

/** Manual journals (old `JournalController`; its messages are copy-pasted, kept as they were). */
@ApiTags('Accounting / Journals')
@Controller('business/ERP/Accounting/COA/journals')
@BusinessAuth()
export class JournalsController {
  constructor(private readonly journals: JournalsService) {}

  @Get()
  @ResponseMessage('Data created successfully')
  index(
    @CurrentUser() user: User,
    @Query() query: ShowJournalQuery,
    @Page(DEFAULT_JOURNAL_PAGE_SIZE) page: PageRequest,
  ) {
    return this.journals.index(
      user.id,
      { ...page, perPage: query.per_page ?? DEFAULT_JOURNAL_PAGE_SIZE },
      query.type,
    );
  }

  @Post()
  @JournalUpload()
  @ResponseMessage('Data created successfully')
  async store(
    @CurrentUser() user: User,
    @Body() dto: StoreJournalDto,
    @UploadedFile() file?: UploadedFileData,
  ) {
    await this.journals.store(user.id, dto, file);
    return null;
  }

  @Get(':id')
  @ResponseMessage('Data created successfully')
  show(@CurrentUser() user: User, @Param('id') id: string) {
    return this.journals.show(user.id, id, I18nContext.current()?.lang ?? 'ar');
  }

  @Put(':id')
  @JournalUpload()
  @ResponseMessage('Data updated successfully')
  async update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UpdateJournalDto,
    @UploadedFile() file?: UploadedFileData,
  ) {
    await this.journals.update(user.id, id, dto, file);
    return null;
  }

  @Patch(':id')
  @JournalUpload()
  @ResponseMessage('Data updated successfully')
  patch(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UpdateJournalDto,
    @UploadedFile() file?: UploadedFileData,
  ) {
    return this.update(user, id, dto, file);
  }

  /** The old method is empty: 200 and nothing is deleted. */
  @Delete(':id')
  @ResponseMessage('')
  destroy() {
    return null;
  }
}

export const MANUAL_JOURNALS_PER_PAGE = 10;

/**
 * Manual entries page of the business dashboard ("القيود اليدوية"): the paginated, searchable
 * list and a real delete (new routes; the old `journals` list and its empty delete stay as
 * they were). Entries are added with `POST journals` (type `manual`).
 */
@ApiTags('Accounting / Journals')
@Controller('business/ERP/Accounting/COA/manual-journals')
@BusinessAuth()
export class ManualJournalsController {
  constructor(private readonly journals: JournalsService) {}

  @Get()
  @ResponseMessage('Data displayed successfully')
  index(
    @CurrentUser() user: User,
    @Page(MANUAL_JOURNALS_PER_PAGE) page: PageRequest,
    @Query('search') search?: unknown,
  ) {
    return this.journals.manualPage(user.id, page, searchText(search));
  }

  /** Archives the entry (it leaves the ledger); 404 for another owner's or an automatic entry. */
  @Delete(':id')
  @ResponseMessage('Data deleted successfully')
  async destroy(@CurrentUser() user: User, @Param('id') id: string) {
    await this.journals.archiveManual(user.id, id);
    return null;
  }
}
