import { Controller, Get } from '@nestjs/common';
import { AdminAuth, BusinessAuth } from '../../auth/guards/auth.decorators';
import { MSG } from '../../catalog/common/http';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import { PaymentMethodsService } from './payment-methods.service';

@Controller('business/paymentMethod')
@BusinessAuth()
export class BusinessPaymentMethodsController {
  constructor(private readonly methods: PaymentMethodsService) {}

  @Get()
  @ResponseMessage(MSG.displayed)
  list(@Page() page: PageRequest) {
    return this.methods.list(page);
  }
}

@Controller('admin/paymentMethod')
@AdminAuth()
export class AdminPaymentMethodsController {
  constructor(private readonly methods: PaymentMethodsService) {}

  @Get()
  @ResponseMessage(MSG.displayed)
  list(@Page() page: PageRequest) {
    return this.methods.list(page);
  }
}
