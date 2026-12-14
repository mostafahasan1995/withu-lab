import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { AdminAuth } from '../../auth/guards/auth.decorators';
import { ProblemOnErrorInterceptor } from '../../common/http/problem-on-error.interceptor';
import { ResponseMessage } from '../../common/http/response-message.decorator';
import { Page } from '../../common/pagination/page-request.decorator';
import type { PageRequest } from '../../common/pagination/paginate';
import { UseValidationStyle } from '../../common/validation/validation-style.decorator';
import { contactMessageFilters } from './contact-message-content';
import { SendContactMessageDto } from './contact-message.dto';
import { ContactMessagesService } from './contact-messages.service';

/**
 * The website's contact form (new routes). Sending needs no login; it counts against the app's
 * rate limit like every route (ThrottlerGuard in app.module.ts, per visitor IP). The admin
 * routes list, open (marks read) and delete the messages.
 */
@Controller()
@UseInterceptors(ProblemOnErrorInterceptor)
export class ContactMessagesController {
  constructor(private readonly service: ContactMessagesService) {}

  /** 422 `{ success, message, errors }` on a bad field, so the form can show each error. */
  @Post('contact-us/messages')
  @UseValidationStyle('laravel')
  @ResponseMessage('Data created successfully')
  send(@Body() dto: SendContactMessageDto) {
    return this.service.send(dto);
  }

  /** Newest first; `search` (name, e-mail, phone), `status` (read | unread), `page`, `per_page`. */
  @Get('admin/contact-us/messages')
  @AdminAuth()
  @ResponseMessage('Data displayed successfully')
  list(@Page(10) page: PageRequest, @Query() query: Record<string, unknown>) {
    return this.service.list(page, contactMessageFilters(query));
  }

  @Get('admin/contact-us/messages/:id')
  @AdminAuth()
  @ResponseMessage('Data displayed successfully')
  show(@Param('id') id: string) {
    return this.service.show(id);
  }

  @Delete('admin/contact-us/messages/:id')
  @AdminAuth()
  @ResponseMessage('Data deleted successfully')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
