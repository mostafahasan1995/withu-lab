import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BusinessAuth } from '../../auth/guards/auth.decorators';
import { CurrentUser } from '../../auth/guards/current-user.decorator';
import { filterText, MSG } from '../../catalog/common/http';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import type { User } from '../../generated/prisma/client';
import { CustomerPaymentsService } from './customer-payments.service';

/** Customer payments (المدفوعات): receipt vouchers the lessor collected from their customers. */
@ApiTags('Finance / Customer payments')
@Controller('business/customer-payments')
@BusinessAuth()
export class CustomerPaymentsController {
  constructor(private readonly payments: CustomerPaymentsService) {}

  @Get()
  @ResponseMessage(MSG.displayed)
  list(
    @CurrentUser() user: User,
    @Page(10) page: PageRequest,
    @Query('search') search?: unknown,
  ) {
    return this.payments.list(user.id, page, filterText(search));
  }

  @Get(':id')
  @ResponseMessage(MSG.displayed)
  show(@CurrentUser() user: User, @Param('id') id: string) {
    return this.payments.show(user.id, id);
  }
}
