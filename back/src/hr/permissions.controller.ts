import { Controller, Get } from '@nestjs/common';
import { BusinessAuth } from '../auth/guards/auth.decorators';
import { ResponseMessage } from '../common/http/response-message.decorator';
import { PermissionsService } from './permissions.service';

@Controller('business/humanResourcesSection/permission')
@BusinessAuth()
export class PermissionsController {
  constructor(private readonly service: PermissionsService) {}

  @Get('index')
  @ResponseMessage('Data displayed successfully')
  index() {
    return this.service.tree();
  }
}
