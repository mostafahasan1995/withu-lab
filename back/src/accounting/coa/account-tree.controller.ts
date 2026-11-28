import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import type { UploadedFile as UploadedFileData } from '../../common/storage/file-storage';
import type { User } from '../../generated/prisma/client';
import { requiredFailure } from '../common/failures';
import { assertUpload, MULTER_LIMITS } from '../common/uploads';
import { requestLang, sendXlsx } from '../common/xlsx-response';
import { AccountTreeExcelService } from './account-tree-excel.service';
import { AccountTreeService } from './account-tree.service';
import {
  AddAccountDto,
  MoveAccountDto,
  SpeedDescriptionDto,
  SpeedNameDto,
  SpeedTypeDto,
  UpdateAccountDto,
} from './dto/account-tree.dto';

/** The old routes took an optional `{account_id?}`; each handler lists the path with and without it. */
const withId = (path: string) => [`${path}/:account_id`, path];

/**
 * Chart of accounts. The archive purge and restore routes of the old API had no controller
 * method (500), so they are not ported.
 */
@ApiTags('Accounting / Chart of accounts')
@Controller('business/ERP/Accounting/COA/account-tree')
@BusinessAuth()
@ResponseMessage('ok')
export class AccountTreeController {
  constructor(
    private readonly tree: AccountTreeService,
    private readonly excel: AccountTreeExcelService,
  ) {}

  @Get('index')
  index(@CurrentUser() user: User) {
    return this.tree.index(user.id, requestLang());
  }

  @Get('add/available-accounts')
  available(
    @CurrentUser() user: User,
    @Query('search') search?: string,
    @Query('context') context?: string,
  ) {
    return this.tree.availableAccounts(
      user.id,
      requestLang(),
      search || undefined,
      context || undefined,
    );
  }

  @Get(withId('add/account-info'))
  accountInfo(@CurrentUser() user: User, @Param('account_id') id?: string) {
    return this.tree.accountInfo(user.id, id, requestLang());
  }

  @Post('add')
  @HttpCode(200)
  add(@CurrentUser() user: User, @Body() dto: AddAccountDto) {
    return this.tree.add(user.id, dto, requestLang());
  }

  @Get(withId('show'))
  show(@CurrentUser() user: User, @Param('account_id') id?: string) {
    return this.tree.show(user.id, id, requestLang());
  }

  @Get(withId('update/details'))
  details(@CurrentUser() user: User, @Param('account_id') id?: string) {
    return this.tree.details(user.id, id, requestLang());
  }

  @Put(withId('update-speed/name'))
  speedName(
    @CurrentUser() user: User,
    @Param('account_id') id: string | undefined,
    @Body() dto: SpeedNameDto,
  ) {
    return this.tree.updateSpeedName(
      user.id,
      this.required(id),
      dto,
      requestLang(),
    );
  }

  @Get(withId('update-speed/type/get'))
  speedTypeGet(@CurrentUser() user: User, @Param('account_id') id?: string) {
    return this.tree.speedType(user.id, this.required(id), requestLang());
  }

  @Put(withId('update-speed/type'))
  speedType(
    @CurrentUser() user: User,
    @Param('account_id') id: string | undefined,
    @Body() dto: SpeedTypeDto,
  ) {
    return this.tree.updateSpeedType(
      user.id,
      this.required(id),
      dto.type_id,
      requestLang(),
    );
  }

  @Put(withId('update-speed/description'))
  speedDescription(
    @CurrentUser() user: User,
    @Param('account_id') id: string | undefined,
    @Body() dto: SpeedDescriptionDto,
  ) {
    return this.tree.updateSpeedDescription(
      user.id,
      this.required(id),
      dto.description,
      requestLang(),
    );
  }

  @Put(withId('update'))
  update(
    @CurrentUser() user: User,
    @Param('account_id') id: string | undefined,
    @Body() dto: UpdateAccountDto,
  ) {
    return this.tree.update(user.id, this.required(id), dto, requestLang());
  }

  @Delete(withId('delete'))
  remove(@CurrentUser() user: User, @Param('account_id') id?: string) {
    return this.tree.delete(user.id, id, requestLang());
  }

  @Get(withId('move/required-data'))
  moveData(@CurrentUser() user: User, @Param('account_id') id?: string) {
    return this.tree.moveRequiredData(user.id, id, requestLang());
  }

  @Post('move')
  @HttpCode(200)
  move(@CurrentUser() user: User, @Body() dto: MoveAccountDto) {
    return this.tree.move(user.id, dto, requestLang());
  }

  @Get('export')
  async export(@CurrentUser() user: User, @Res() res: Response) {
    sendXlsx(res, await this.excel.exportTree(user.id, requestLang()));
  }

  @Get('export/template/:num_row')
  async template(
    @CurrentUser() user: User,
    @Param('num_row', ParseIntPipe) rows: number,
    @Res() res: Response,
  ) {
    sendXlsx(
      res,
      await this.excel.exportTemplate(user.id, requestLang(), rows),
    );
  }

  @Post('import')
  @HttpCode(200)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', MULTER_LIMITS))
  async import(
    @CurrentUser() user: User,
    @UploadedFile() file?: UploadedFileData,
  ) {
    if (!file) throw requiredFailure('file');
    assertUpload(file, 'file', { mimes: ['xls', 'xlsx'], maxKb: Infinity });
    await this.excel.importTree(user.id, file.buffer);
    return null;
  }

  @Get('archive/get')
  archived(@CurrentUser() user: User) {
    return this.tree.archived(user.id);
  }

  private required(id: string | undefined): string {
    if (!id) throw requiredFailure('account_id');
    return id;
  }
}
