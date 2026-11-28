import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import { PaymentNoticeDto } from '../invoices/dto/invoice.dto';
import { BillPaymentsService } from './bill-payments.service';

@ApiTags('Accounting / Bill payments')
@Controller('business/ERP/Accounting/billPayments')
@BusinessAuth()
export class BillPaymentsController {
  constructor(private readonly payments: BillPaymentsService) {}

  @Post()
  @HttpCode(201)
  @ResponseMessage('Data created successfully')
  store(@CurrentUser() user: User, @Body() dto: PaymentNoticeDto) {
    return this.payments.store(user.id, dto);
  }

  @Get()
  @ResponseMessage('ok')
  index(@CurrentUser() user: User, @Page(0) page: PageRequest) {
    return this.payments.index(user.id, page);
  }

  @Get(':id')
  @ResponseMessage('ok')
  show(@CurrentUser() user: User, @Param('id') id: string) {
    return this.payments.show(user.id, id);
  }
}
