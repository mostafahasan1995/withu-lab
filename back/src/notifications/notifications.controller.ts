import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BusinessAuth, OrdinaryAuth } from '../auth/guards/auth.decorators';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { Page } from '../common/pagination/page-request.decorator';
import type { PageRequest } from '../common/pagination/paginate';
import { DeleteNotificationsDto } from './dto/delete-notifications.dto';
import { NotificationsService } from './notifications.service';

interface Account {
  id: string;
}

@ApiTags('Notifications')
@Controller('business/notification')
@BusinessAuth()
@ResponseMessage('ok')
export class BusinessNotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  index(@CurrentUser() user: Account, @Page() page: PageRequest) {
    return this.notifications.list('business', user.id, page);
  }

  // State changes on GET, as in the old API.
  @Get('readAll')
  readAll(@CurrentUser() user: Account) {
    return this.notifications.readAll('business', user.id);
  }

  @Get('makeRead')
  makeRead(@CurrentUser() user: Account, @Page() page: PageRequest) {
    return this.notifications.readAllAndList('business', user.id, page);
  }
}

@ApiTags('Notifications')
@Controller('ordinaries/notification')
@OrdinaryAuth()
@ResponseMessage('ok')
export class OrdinaryNotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  index(@CurrentUser() user: Account, @Page() page: PageRequest) {
    return this.notifications.list('ordinary', user.id, page);
  }

  @Get('readAll')
  readAll(@CurrentUser() user: Account) {
    return this.notifications.readAll('ordinary', user.id);
  }

  @Get('read/:id')
  readOne(@CurrentUser() user: Account, @Param('id') id: string) {
    return this.notifications.readOne('ordinary', user.id, id);
  }

  @Post('delete')
  @HttpCode(200)
  delete(@CurrentUser() user: Account, @Body() dto: DeleteNotificationsDto) {
    return this.notifications.remove('ordinary', user.id, dto.values);
  }

  @Get('show/:id')
  show(@CurrentUser() user: Account, @Param('id') id: string) {
    return this.notifications.show('ordinary', user.id, id);
  }
}
