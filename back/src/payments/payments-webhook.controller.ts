import { Controller, HttpCode, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { PaymentWebhookService } from './payment-webhook.service';

/** Payment provider notifications. Public: the provider signs each call and the gateway checks it. */
@Controller('payments')
export class PaymentsWebhookController {
  constructor(private readonly webhook: PaymentWebhookService) {}

  @Post('webhook')
  @HttpCode(200)
  @ResponseMessage('ok')
  receive(@Req() request: Request & { rawBody?: Buffer }) {
    return this.webhook.handle({
      rawBody: request.rawBody,
      body: request.body,
      headers: request.headers,
    });
  }
}
