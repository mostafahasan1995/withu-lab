import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AdminAuth, BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { filterText, MSG } from '../../catalog/common/http';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { UploadedFile as Upload } from '../../common/storage/file-storage';
import type { User } from '../../generated/prisma/client';
import { PaymentsDueToLessorDto } from './payments-due.dto';
import { PaymentsDueService } from './payments-due.service';

/** Payouts WithU made to the logged-in lessor. */
@Controller('business/payments')
@BusinessAuth()
export class BusinessPaymentsController {
  constructor(private readonly payments: PaymentsDueService) {}

  @Get()
  @ResponseMessage(MSG.displayed)
  list(
    @Query('status') status: unknown,
    @Page(0) page: PageRequest,
    @CurrentUser() user: User,
  ) {
    return this.payments.list(user.id, filterText(status), page);
  }

  @Get(':id')
  @ResponseMessage(MSG.displayed)
  show(@Param('id') id: string, @CurrentUser() user: User) {
    return this.payments.show(user.id, id);
  }
}

@Controller('admin')
@AdminAuth()
export class AdminPaymentsController {
  constructor(private readonly payments: PaymentsDueService) {}

  @Get('financeSection/payments/index')
  @ResponseMessage(MSG.ok)
  delivered(@Page(0) page: PageRequest) {
    return this.payments.allDelivered(page);
  }

  @Post('addNewPaymentsDueToLessor')
  @UseInterceptors(FileInterceptor('image'))
  @ResponseMessage(MSG.created)
  store(@Body() dto: PaymentsDueToLessorDto, @UploadedFile() image?: Upload) {
    return this.payments.store(dto, image);
  }
}
