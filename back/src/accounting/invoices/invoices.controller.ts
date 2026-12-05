import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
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
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { UploadedFile as UploadedFileData } from '../../common/storage/file-storage';
import type { User } from '../../generated/prisma/client';
import { requiredFailure } from '../common/failures';
import { assertUpload, MULTER_LIMITS } from '../common/uploads';
import { sendXlsx } from '../common/xlsx-response';
import { ReferenceDataService } from '../misc/reference-data.service';
import {
  PaymentNoticeDto,
  ReturnedInvoiceDto,
  StoreInvoiceDto,
  UpdateInvoiceDto,
} from './dto/invoice.dto';
import { InvoiceExcelService } from './invoice-excel.service';
import { InvoiceSupportService } from './invoice-support.service';
import { PurchaseInvoicesService } from './purchase-invoices.service';
import { ReturnedInvoicesService } from './returned-invoices.service';

const BASE = 'business/ERP/Accounting/accountingInvoice';

/** Purchase invoices (old `AccountingInvoiceController`). */
@ApiTags('Accounting / Purchase invoices')
@Controller(`${BASE}/purchases`)
@BusinessAuth()
export class PurchaseInvoicesController {
  constructor(private readonly invoices: PurchaseInvoicesService) {}

  @Post()
  @HttpCode(201)
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(FileInterceptor('file', MULTER_LIMITS))
  @ResponseMessage('Data created successfully')
  store(
    @CurrentUser() user: User,
    @Body() dto: StoreInvoiceDto,
    @UploadedFile() file?: UploadedFileData,
  ) {
    return this.invoices.store(user.id, dto, file);
  }

  /** `search`: invoice number, readable id (BIL...) or supplier name. */
  @Get()
  @ResponseMessage('ok')
  index(
    @CurrentUser() user: User,
    @Page(0) page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.invoices.index(user.id, page, search);
  }

  @Get(':id')
  @ResponseMessage('common.ok')
  show(@CurrentUser() user: User, @Param('id') id: string) {
    return this.invoices.show(user.id, id);
  }

  @Delete(':id')
  @ResponseMessage('common.ok')
  async remove(@CurrentUser() user: User, @Param('id') id: string) {
    await this.invoices.delete(user.id, id);
    return null;
  }

  @Put(':id')
  @HttpCode(201)
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(FileInterceptor('file', MULTER_LIMITS))
  @ResponseMessage('ok')
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UpdateInvoiceDto,
    @UploadedFile() file?: UploadedFileData,
  ) {
    return this.invoices.update(user.id, id, dto, file);
  }
}

/** Returned purchase invoices. The old `delete` method does not exist (500), so that route is not ported. */
@ApiTags('Accounting / Returned invoices')
@Controller(`${BASE}/returned`)
@BusinessAuth()
export class ReturnedInvoicesController {
  constructor(private readonly returned: ReturnedInvoicesService) {}

  @Post()
  @HttpCode(201)
  @ResponseMessage('Data created successfully')
  store(@CurrentUser() user: User, @Body() dto: ReturnedInvoiceDto) {
    return this.returned.store(user.id, dto);
  }

  /** `search`: invoice number, readable id (BIL...) or supplier name. */
  @Get()
  @ResponseMessage('ok')
  index(
    @CurrentUser() user: User,
    @Page(0) page: PageRequest,
    @Query('search') search?: string,
  ) {
    return this.returned.index(user.id, page, search);
  }

  /** The old method is empty: 200 and an empty body. */
  @Get(':id')
  @ResponseMessage('')
  show() {
    return null;
  }
}

/** Excel, creditor notice, invoice products and payment terms. */
@ApiTags('Accounting / Invoice tools')
@Controller(BASE)
@BusinessAuth()
export class InvoiceToolsController {
  constructor(
    private readonly excel: InvoiceExcelService,
    private readonly support: InvoiceSupportService,
    private readonly reference: ReferenceDataService,
  ) {}

  @Get('export3')
  async exportTemplate(@CurrentUser() user: User, @Res() res: Response) {
    sendXlsx(res, await this.excel.exportTemplate(user.id));
  }

  @Post('import')
  @HttpCode(200)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', MULTER_LIMITS))
  @ResponseMessage('ok')
  async import(
    @CurrentUser() user: User,
    @UploadedFile() file?: UploadedFileData,
  ) {
    if (!file) throw requiredFailure('file');
    assertUpload(file, 'file', { mimes: ['xls', 'xlsx'], maxKb: Infinity });
    await this.excel.importInvoices(user.id, file.buffer);
    return null;
  }

  @Get('export')
  async export(@CurrentUser() user: User, @Res() res: Response) {
    sendXlsx(res, await this.excel.exportInvoices(user.id));
  }

  @Post('creditorNotice')
  @HttpCode(201)
  @ResponseMessage('Data created successfully')
  creditorNotice(@CurrentUser() user: User, @Body() dto: PaymentNoticeDto) {
    return this.support.createCreditorNotice(user.id, dto);
  }

  @Get('productInvoices/:invoiceId')
  @ResponseMessage('common.ok')
  productLines(
    @CurrentUser() user: User,
    @Param('invoiceId') invoiceId: string,
  ) {
    return this.support.productLines(user.id, invoiceId);
  }

  @Get('payment-terms')
  @ResponseMessage('ok')
  paymentTerms(@Page(0) page: PageRequest) {
    return this.reference.paymentTerms(page);
  }
}
