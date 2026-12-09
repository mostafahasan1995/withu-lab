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
  UseInterceptors,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { I18nContext } from 'nestjs-i18n';
import { BusinessAuth } from '../auth/guards/auth.decorators';
import { filterText } from '../catalog/common/http';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { ProblemOnErrorInterceptor } from '../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { Page } from '../common/pagination/page-request.decorator';
import type { PageRequest } from '../common/pagination/paginate';
import type { User } from '../generated/prisma/client';
import { BankAccountsService } from './bank-accounts.service';
import { CreditorInvoicesService } from './creditor-invoices.service';
import {
  StoreBankAccountDto,
  UpdateBankAccountDto,
} from './dto/bank-account.dto';
import {
  CreditInvoiceDto,
  PayInvoiceDto,
  StoreInvoiceDto,
} from './dto/invoice.dto';
import { ElectronicInvoicesService } from './electronic-invoices.service';

/** Sales e-invoices (old `ElectronicInvoicesController`). */
@ApiTags('E-invoices')
@Controller('business/ERP/electronicInvoices')
@BusinessAuth()
@UseInterceptors(ProblemOnErrorInterceptor)
export class ElectronicInvoicesController {
  constructor(private readonly invoices: ElectronicInvoicesService) {}

  @Post()
  @ResponseMessage('Data created successfully')
  store(@CurrentUser() user: User, @Body() dto: StoreInvoiceDto) {
    return this.invoices.store(user.id, dto);
  }

  @Get()
  @ResponseMessage('ok')
  index(
    @CurrentUser() user: User,
    @Page(0) page: PageRequest,
    @Query() query: Record<string, unknown>,
  ) {
    return this.invoices.index(user.id, page, {
      status: filterText(query.status),
      invoice_type: filterText(query.invoice_type),
      from_date: filterText(query.from_date),
      to_date: filterText(query.to_date),
      search: filterText(query.search),
    });
  }

  // Registered before the other single-segment GET routes, as in the old routes file:
  // `payment-methods` and `payment-details` without an id end up here (and answer null data).
  @Get(':id')
  @ResponseMessage('ok')
  show(@CurrentUser() user: User, @Param('id') id: string) {
    return this.invoices.show(user.id, id);
  }

  @Get('payment-details/:id')
  @ResponseMessage('Payment details retrieved successfully.')
  paymentDetails(@CurrentUser() user: User, @Param('id') id: string) {
    return this.invoices.paymentDetails(
      user.id,
      id,
      I18nContext.current()?.lang ?? 'ar',
    );
  }

  @Put(['pay', 'pay/:id'])
  @HttpCode(200)
  @ResponseMessage('Payment has been successfully processed.')
  pay(
    @CurrentUser() user: User,
    @Param('id') id: string | undefined,
    @Body() dto: PayInvoiceDto,
  ) {
    return this.invoices.pay(user.id, id, dto);
  }

  /** The owner's coupon with this code if it can be used now (400 otherwise): the add form's check. */
  @Get('coupon/:code')
  @ResponseMessage('ok')
  coupon(@CurrentUser() user: User, @Param('code') code: string) {
    return this.invoices.coupon(user.id, code);
  }

  @Get('product/:productId')
  @ResponseMessage('ok')
  ofProduct(@CurrentUser() user: User, @Param('productId') productId: string) {
    return this.invoices.invoicesOfProduct(user.id, productId);
  }
}

@ApiTags('E-invoices')
@Controller('business/ERP/bankAccounts')
@BusinessAuth()
@UseInterceptors(ProblemOnErrorInterceptor)
export class BankAccountsController {
  constructor(private readonly accounts: BankAccountsService) {}

  @Get()
  @ResponseMessage('Data displayed successfully')
  index(
    @CurrentUser() user: User,
    @Page(8) page: PageRequest,
    @Query('search') search?: unknown,
  ) {
    return this.accounts.index(user.id, page, filterText(search));
  }

  /** One of the business' own accounts (`null` data for an unknown or foreign id). */
  @Get(':id')
  @ResponseMessage('Data displayed successfully')
  show(@CurrentUser() user: User, @Param('id') id: string) {
    return this.accounts.show(user.id, id);
  }

  @Post()
  @ResponseMessage('Data created successfully')
  store(@CurrentUser() user: User, @Body() dto: StoreBankAccountDto) {
    return this.accounts.store(user.id, dto);
  }

  // The old code answers 201 "Data created successfully" for an update too.
  @Put(':id')
  @HttpCode(201)
  @ResponseMessage('Data created successfully')
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UpdateBankAccountDto,
  ) {
    return this.accounts.update(user.id, id, dto);
  }

  @Delete(':id')
  @ResponseMessage('common.ok')
  async remove(@CurrentUser() user: User, @Param('id') id: string) {
    await this.accounts.remove(user.id, id);
    return null;
  }
}

@ApiTags('E-invoices')
@Controller('business/ERP/creditorInvoices')
@BusinessAuth()
@UseInterceptors(ProblemOnErrorInterceptor)
export class CreditorInvoicesController {
  constructor(private readonly notes: CreditorInvoicesService) {}

  @Post()
  @ResponseMessage('Data created successfully')
  store(@CurrentUser() user: User, @Body() dto: CreditInvoiceDto) {
    return this.notes.store(user.id, dto);
  }
}
